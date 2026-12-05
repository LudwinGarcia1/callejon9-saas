package com.callejon9.sale.service;

import com.callejon9.cashier.repository.CashSessionRepository;
import com.callejon9.cashier.service.CashSessionRequiredException;
import com.callejon9.catalog.service.RecipeService;
import com.callejon9.marketing.service.MarketingService;
import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderStatus;
import com.callejon9.order.repository.OrderItemRepository;
import com.callejon9.order.repository.OrderRepository;
import com.callejon9.order.service.FolioGenerator;
import com.callejon9.sale.domain.PaymentMethod;
import com.callejon9.sale.domain.Sale;
import com.callejon9.sale.domain.SaleStatus;
import com.callejon9.sale.repository.SaleRepository;
import com.callejon9.sale.web.dto.PaymentRequest;
import com.callejon9.sale.web.dto.SplitItemSelection;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import com.callejon9.shared.observability.BusinessMetrics;
import com.callejon9.table.service.TableService;
import com.callejon9.ticket.domain.Ticket;
import com.callejon9.ticket.domain.TicketItemSnapshot;
import com.callejon9.ticket.repository.TicketRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cierra la cuenta de una orden: crea la venta y su ticket inmutable, marca
 * la orden como PAID y libera la mesa. Todo en una sola transaccion, tal
 * como lo exige la regla de negocio (si algo falla a la mitad, nada de esto
 * debe quedar a medias).
 *
 * El TenantContext ya esta fijado por TenantFilter antes de que la peticion
 * llegue aqui, asi que @Transactional declarativo alcanza (mismo patron que
 * OrderService).
 */
@Service
public class CheckoutService {

    private static final String TICKET_FOLIO_PREFIX = "TCK-";

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final SaleRepository saleRepository;
    private final TicketRepository ticketRepository;
    private final TableService tableService;
    private final FolioGenerator folioGenerator;
    private final com.callejon9.sale.repository.PaymentRepository paymentRepository;
    private final CashSessionRepository cashSessionRepository;
    private final RecipeService recipeService;
    private final MarketingService marketingService;

    public CheckoutService(
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            SaleRepository saleRepository,
            TicketRepository ticketRepository,
            TableService tableService,
            FolioGenerator folioGenerator,
            com.callejon9.sale.repository.PaymentRepository paymentRepository,
            CashSessionRepository cashSessionRepository) {
        this(orderRepository, orderItemRepository, saleRepository, ticketRepository,
                tableService, folioGenerator, paymentRepository, cashSessionRepository, null, null);
    }

    public CheckoutService(
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            SaleRepository saleRepository,
            TicketRepository ticketRepository,
            TableService tableService,
            FolioGenerator folioGenerator,
            com.callejon9.sale.repository.PaymentRepository paymentRepository,
            CashSessionRepository cashSessionRepository,
            RecipeService recipeService) {
        this(orderRepository, orderItemRepository, saleRepository, ticketRepository,
                tableService, folioGenerator, paymentRepository, cashSessionRepository, recipeService, null);
    }

    @Autowired
    public CheckoutService(
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            SaleRepository saleRepository,
            TicketRepository ticketRepository,
            TableService tableService,
            FolioGenerator folioGenerator,
            com.callejon9.sale.repository.PaymentRepository paymentRepository,
            CashSessionRepository cashSessionRepository,
            RecipeService recipeService,
            MarketingService marketingService) {
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.saleRepository = saleRepository;
        this.ticketRepository = ticketRepository;
        this.tableService = tableService;
        this.folioGenerator = folioGenerator;
        this.paymentRepository = paymentRepository;
        this.cashSessionRepository = cashSessionRepository;
        this.recipeService = recipeService;
        this.marketingService = marketingService;
    }

    @Transactional
    public Ticket checkout(UUID orderId, com.callejon9.sale.web.dto.CheckoutRequest request, UUID cashierId) {
        BigDecimal tipPercent = request.tipPercent();
        Order order = orderRepository.findForCheckout(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("La orden " + orderId + " no existe."));

        if (order.getStatus() == OrderStatus.PAID || order.getStatus() == OrderStatus.CANCELED) {
            throw new BusinessRuleException(
                    "La orden " + order.getFolio() + " ya esta " + order.getStatus()
                            + " y no admite cobro.");
        }

        List<OrderItem> items = orderItemRepository.findByOrderIdOrderByOrderedAt(orderId);
        if (items.isEmpty()) {
            throw new BusinessRuleException(
                    "La orden " + order.getFolio() + " no tiene productos que cobrar.");
        }

        List<TicketItemSnapshot> snapshot = new ArrayList<>();
        for (OrderItem item : items) {
            int remaining = item.getQuantity() - item.getPaidQuantity();
            if (remaining > 0) {
                snapshot.add(toSnapshot(item, remaining));
                item.setPaidQuantity(item.getQuantity());
            }
        }
        if (snapshot.isEmpty()) {
            throw new BusinessRuleException(
                    "Todos los platillos de la orden " + order.getFolio() + " ya fueron liquidados.");
        }
        orderItemRepository.saveAll(items);

        BigDecimal subtotal = snapshot.stream()
                .map(TicketItemSnapshot::subtotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        MarketingService.AppliedCoupon appliedCoupon = resolveCouponForOrder(order, request.couponCode(), subtotal);
        BigDecimal discountAmount = appliedCoupon.discountAmount();
        BigDecimal netSubtotal = subtotal.subtract(discountAmount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal tip = netSubtotal.multiply(tipPercent)
                .divide(BigDecimal.valueOf(100), 10, RoundingMode.HALF_UP)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal total = netSubtotal.add(tip).setScale(2, RoundingMode.HALF_UP);

        if (request.payments() != null && request.paymentMethod() != null) {
            throw new InvalidPaymentException("Envía payments o paymentMethod, no ambos.");
        }
        var requestedPayments = request.payments() != null ? request.payments()
                : List.of(new com.callejon9.sale.web.dto.PaymentRequest(request.paymentMethod(), total));
        var payments = PaymentAllocation.allocate(requestedPayments, total);
        PaymentMethod paymentMethod = payments.size() == 1 ? payments.getFirst().method() : PaymentMethod.MIXED;

        com.callejon9.cashier.domain.CashSession cashSession = null;
        if (cashierId != null) {
            cashSession = cashSessionRepository.findOpenForCashierForUpdate(cashierId)
                    .orElseThrow(CashSessionRequiredException::new);
        }

        Instant now = Instant.now();

        Sale sale = saleRepository.save(Sale.builder()
                .orderId(order.getId())
                .tableId(order.getTableId())
                .cashierId(cashierId)
                .cashSessionId(cashSession != null ? cashSession.getId() : null)
                .status(SaleStatus.COMPLETED)
                .paymentMethod(paymentMethod)
                .subtotal(subtotal)
                .couponCode(appliedCoupon.code())
                .discountAmount(discountAmount)
                .tip(tip)
                .total(total)
                .build());

        for (var payment : payments) {
            paymentRepository.save(com.callejon9.sale.domain.Payment.builder()
                    .saleId(sale.getId())
                    .provider(payment.method() == PaymentMethod.MERCADOPAGO ? "MERCADOPAGO" : "MANUAL")
                    .method(payment.method())
                    .amount(payment.amount())
                    .receivedAmount(payment.receivedAmount())
                    .status("COMPLETED")
                    .build());
        }
        paymentRepository.flush();

        Ticket ticket = ticketRepository.save(Ticket.builder()
                .saleId(sale.getId())
                .orderId(order.getId())
                .folio(folioGenerator.next(TICKET_FOLIO_PREFIX))
                .itemsSnapshot(snapshot)
                .paymentsSnapshot(payments)
                .change(payments.stream().map(com.callejon9.ticket.domain.TicketPaymentSnapshot::change)
                        .reduce(BigDecimal.ZERO, BigDecimal::add))
                .subtotal(subtotal)
                .couponCode(appliedCoupon.code())
                .discountAmount(discountAmount)
                .tip(tip)
                .tipPercent(tipPercent.setScale(2, RoundingMode.HALF_UP))
                .total(total)
                .paymentMethod(paymentMethod)
                .closedAt(now)
                .build());

        order.setStatus(OrderStatus.PAID);
        order.setClosedAt(now);
        orderRepository.save(order);

        if (order.getTableId() != null) {
            tableService.free(order.getTableId());
        }

        deductInventoryForSnapshot(order.getTenantId(), ticket.getFolio(), snapshot, cashierId);
        earnLoyaltyStampIfPresent(order.getTenantId(), request.loyaltyPhone(), order.getCustomerName(), total);
        BusinessMetrics.checkoutCompleted();
        return ticket;
    }

    @Transactional
    public Ticket checkoutMercadoPago(UUID orderId, BigDecimal tipPercent, String providerPaymentId) {
        Order order = orderRepository.findForCheckout(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("La orden " + orderId + " no existe."));

        if (order.getStatus() == OrderStatus.PAID) {
            return ticketRepository.findFirstByOrderIdOrderByClosedAtDesc(orderId)
                    .or(() -> ticketRepository.findByOrderId(orderId))
                    .orElseThrow(() -> new BusinessRuleException("La orden " + order.getFolio() + " ya esta pagada pero no tiene ticket."));
        }

        if (order.getStatus() == OrderStatus.CANCELED) {
            throw new BusinessRuleException("La orden " + order.getFolio() + " esta cancelada y no admite cobro.");
        }

        List<OrderItem> items = orderItemRepository.findByOrderIdOrderByOrderedAt(orderId);
        if (items.isEmpty()) {
            throw new BusinessRuleException("La orden " + order.getFolio() + " no tiene productos que cobrar.");
        }

        BigDecimal effectiveTipPercent = tipPercent != null ? tipPercent : BigDecimal.ZERO;
        List<TicketItemSnapshot> snapshot = new ArrayList<>();
        for (OrderItem item : items) {
            int remaining = item.getQuantity() - item.getPaidQuantity();
            if (remaining > 0) {
                snapshot.add(toSnapshot(item, remaining));
                item.setPaidQuantity(item.getQuantity());
            }
        }
        if (snapshot.isEmpty()) {
            throw new BusinessRuleException("Todos los platillos de la orden " + order.getFolio() + " ya fueron pagados.");
        }
        orderItemRepository.saveAll(items);

        BigDecimal subtotal = snapshot.stream()
                .map(TicketItemSnapshot::subtotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        MarketingService.AppliedCoupon appliedCoupon = resolveCouponForOrder(order, null, subtotal);
        BigDecimal discountAmount = appliedCoupon.discountAmount();
        BigDecimal netSubtotal = subtotal.subtract(discountAmount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal tip = netSubtotal.multiply(effectiveTipPercent)
                .divide(BigDecimal.valueOf(100), 10, RoundingMode.HALF_UP)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal total = netSubtotal.add(tip).setScale(2, RoundingMode.HALF_UP);

        PaymentMethod paymentMethod = PaymentMethod.MERCADOPAGO;
        var paymentSnapshot = List.of(new com.callejon9.ticket.domain.TicketPaymentSnapshot(paymentMethod, total, total, BigDecimal.ZERO));

        Instant now = Instant.now();

        Sale sale = saleRepository.save(Sale.builder()
                .orderId(order.getId())
                .tableId(order.getTableId())
                .cashierId(null)
                .cashSessionId(null)
                .status(SaleStatus.COMPLETED)
                .paymentMethod(paymentMethod)
                .subtotal(subtotal)
                .couponCode(appliedCoupon.code())
                .discountAmount(discountAmount)
                .tip(tip)
                .total(total)
                .build());

        paymentRepository.save(com.callejon9.sale.domain.Payment.builder()
                .saleId(sale.getId())
                .provider("MERCADOPAGO")
                .providerPaymentId(providerPaymentId)
                .method(paymentMethod)
                .amount(total)
                .receivedAmount(total)
                .status("COMPLETED")
                .build());
        paymentRepository.flush();

        Ticket ticket = ticketRepository.save(Ticket.builder()
                .saleId(sale.getId())
                .orderId(order.getId())
                .folio(folioGenerator.next(TICKET_FOLIO_PREFIX))
                .itemsSnapshot(snapshot)
                .paymentsSnapshot(paymentSnapshot)
                .change(BigDecimal.ZERO)
                .subtotal(subtotal)
                .couponCode(appliedCoupon.code())
                .discountAmount(discountAmount)
                .tip(tip)
                .tipPercent(effectiveTipPercent.setScale(2, RoundingMode.HALF_UP))
                .total(total)
                .paymentMethod(paymentMethod)
                .closedAt(now)
                .build());

        order.setStatus(OrderStatus.PAID);
        order.setClosedAt(now);
        orderRepository.save(order);

        if (order.getTableId() != null) {
            tableService.free(order.getTableId());
        }

        deductInventoryForSnapshot(order.getTenantId(), ticket.getFolio(), snapshot, null);
        return ticket;
    }

    /**
     * Cobra un subconjunto especifico de platillos de una orden abierta
     * (Division de Cuenta por Platillo). Emite un Sale + Ticket inmutable solo
     * por esas partidas, incrementa {@code paidQuantity} y cierra la orden y
     * libera la mesa automaticamente cuando ya no quedan unidades pendientes.
     */
    @Transactional
    public Ticket checkoutByItems(
            UUID orderId,
            List<SplitItemSelection> selections,
            BigDecimal tipPercent,
            List<PaymentRequest> requestedPayments,
            UUID cashierId,
            String providerPaymentId) {
        return checkoutByItems(orderId, selections, tipPercent, requestedPayments, cashierId, providerPaymentId, null, null);
    }

    @Transactional
    public Ticket checkoutByItems(
            UUID orderId,
            List<SplitItemSelection> selections,
            BigDecimal tipPercent,
            List<PaymentRequest> requestedPayments,
            UUID cashierId,
            String providerPaymentId,
            String couponCode,
            String loyaltyPhone) {
        if (selections == null || selections.isEmpty()) {
            throw new BusinessRuleException("Selecciona al menos un platillo para cobrar.");
        }

        Order order = orderRepository.findForCheckout(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("La orden " + orderId + " no existe."));

        if (order.getStatus() == OrderStatus.PAID || order.getStatus() == OrderStatus.CANCELED) {
            throw new BusinessRuleException(
                    "La orden " + order.getFolio() + " ya esta " + order.getStatus() + " y no admite cobro.");
        }

        List<OrderItem> allItems = orderItemRepository.findByOrderIdOrderByOrderedAt(orderId);
        if (allItems.isEmpty()) {
            throw new BusinessRuleException("La orden " + order.getFolio() + " no tiene productos que cobrar.");
        }

        Map<UUID, OrderItem> itemById = allItems.stream()
                .collect(Collectors.toMap(OrderItem::getId, item -> item, (a, b) -> a, LinkedHashMap::new));

        Map<UUID, Integer> requestedQtyByItem = new LinkedHashMap<>();
        for (SplitItemSelection sel : selections) {
            if (sel.quantity() <= 0) {
                throw new BusinessRuleException("La cantidad a cobrar por platillo debe ser mayor a cero.");
            }
            requestedQtyByItem.merge(sel.orderItemId(), sel.quantity(), Integer::sum);
        }

        List<TicketItemSnapshot> snapshot = new ArrayList<>();
        for (var entry : requestedQtyByItem.entrySet()) {
            OrderItem item = itemById.get(entry.getKey());
            if (item == null) {
                throw new BusinessRuleException("Uno de los platillos seleccionados no pertenece a esta orden.");
            }
            int remaining = item.getQuantity() - item.getPaidQuantity();
            if (entry.getValue() > remaining) {
                throw new BusinessRuleException(
                        "Solo quedan " + remaining + " unidad(es) pendientes de pago para " + item.getProductName() + ".");
            }
            snapshot.add(toSnapshot(item, entry.getValue()));
            item.setPaidQuantity(item.getPaidQuantity() + entry.getValue());
        }

        BigDecimal effectiveTipPercent = tipPercent != null ? tipPercent : BigDecimal.ZERO;
        BigDecimal subtotal = snapshot.stream()
                .map(TicketItemSnapshot::subtotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        MarketingService.AppliedCoupon appliedCoupon = (marketingService != null
                && couponCode != null && !couponCode.isBlank())
                ? marketingService.consumeCoupon(order.getTenantId(), couponCode, subtotal)
                : MarketingService.AppliedCoupon.NONE;
        BigDecimal discountAmount = appliedCoupon.discountAmount();
        BigDecimal netSubtotal = subtotal.subtract(discountAmount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal tip = netSubtotal.multiply(effectiveTipPercent)
                .divide(BigDecimal.valueOf(100), 10, RoundingMode.HALF_UP)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal total = netSubtotal.add(tip).setScale(2, RoundingMode.HALF_UP);

        List<PaymentRequest> effectivePayments = (requestedPayments != null && !requestedPayments.isEmpty())
                ? requestedPayments
                : List.of(new PaymentRequest(PaymentMethod.MERCADOPAGO, total));
        var payments = PaymentAllocation.allocate(effectivePayments, total);
        PaymentMethod paymentMethod = payments.size() == 1 ? payments.getFirst().method() : PaymentMethod.MIXED;

        com.callejon9.cashier.domain.CashSession cashSession = null;
        if (cashierId != null) {
            cashSession = cashSessionRepository.findOpenForCashierForUpdate(cashierId)
                    .orElseThrow(CashSessionRequiredException::new);
        }

        Instant now = Instant.now();

        Sale sale = saleRepository.save(Sale.builder()
                .orderId(order.getId())
                .tableId(order.getTableId())
                .cashierId(cashierId)
                .cashSessionId(cashSession != null ? cashSession.getId() : null)
                .status(SaleStatus.COMPLETED)
                .paymentMethod(paymentMethod)
                .subtotal(subtotal)
                .couponCode(appliedCoupon.code())
                .discountAmount(discountAmount)
                .tip(tip)
                .total(total)
                .build());

        for (var payment : payments) {
            paymentRepository.save(com.callejon9.sale.domain.Payment.builder()
                    .saleId(sale.getId())
                    .provider(payment.method() == PaymentMethod.MERCADOPAGO ? "MERCADOPAGO" : "MANUAL")
                    .providerPaymentId(payment.method() == PaymentMethod.MERCADOPAGO ? providerPaymentId : null)
                    .method(payment.method())
                    .amount(payment.amount())
                    .receivedAmount(payment.receivedAmount())
                    .status("COMPLETED")
                    .build());
        }
        paymentRepository.flush();

        Ticket ticket = ticketRepository.save(Ticket.builder()
                .saleId(sale.getId())
                .orderId(order.getId())
                .folio(folioGenerator.next(TICKET_FOLIO_PREFIX))
                .itemsSnapshot(snapshot)
                .paymentsSnapshot(payments)
                .change(payments.stream().map(com.callejon9.ticket.domain.TicketPaymentSnapshot::change)
                        .reduce(BigDecimal.ZERO, BigDecimal::add))
                .subtotal(subtotal)
                .couponCode(appliedCoupon.code())
                .discountAmount(discountAmount)
                .tip(tip)
                .tipPercent(effectiveTipPercent.setScale(2, RoundingMode.HALF_UP))
                .total(total)
                .paymentMethod(paymentMethod)
                .closedAt(now)
                .build());

        orderItemRepository.saveAll(allItems);

        boolean fullyPaid = allItems.stream().allMatch(it -> it.getPaidQuantity() >= it.getQuantity());
        if (fullyPaid) {
            order.setStatus(OrderStatus.PAID);
            order.setClosedAt(now);
            orderRepository.save(order);
            if (order.getTableId() != null) {
                tableService.free(order.getTableId());
            }
        }

        deductInventoryForSnapshot(order.getTenantId(), ticket.getFolio(), snapshot, cashierId);
        earnLoyaltyStampIfPresent(order.getTenantId(), loyaltyPhone, order.getCustomerName(), total);
        BusinessMetrics.checkoutCompleted();
        return ticket;
    }

    private MarketingService.AppliedCoupon resolveCouponForOrder(
            Order order, String requestCouponCode, BigDecimal subtotal) {
        if (marketingService != null && requestCouponCode != null && !requestCouponCode.isBlank()) {
            return marketingService.consumeCoupon(order.getTenantId(), requestCouponCode, subtotal);
        }
        if (order.getCouponCode() != null && order.getDiscountAmount() != null
                && order.getDiscountAmount().signum() > 0) {
            BigDecimal capped = order.getDiscountAmount().min(subtotal).setScale(2, RoundingMode.HALF_UP);
            return new MarketingService.AppliedCoupon(order.getCouponCode(), capped);
        }
        return MarketingService.AppliedCoupon.NONE;
    }

    private void earnLoyaltyStampIfPresent(
            UUID tenantId, String loyaltyPhone, String customerName, BigDecimal total) {
        if (marketingService == null || loyaltyPhone == null || loyaltyPhone.isBlank()) {
            return;
        }
        marketingService.earnStamp(tenantId, loyaltyPhone, customerName, total);
    }

    private void deductInventoryForSnapshot(
            UUID tenantId, String ticketFolio, List<TicketItemSnapshot> snapshot, UUID userId) {
        if (recipeService == null || snapshot == null || snapshot.isEmpty()) {
            return;
        }
        Map<UUID, Integer> qtyByProduct = new LinkedHashMap<>();
        for (TicketItemSnapshot line : snapshot) {
            if (line.productId() != null && line.quantity() > 0) {
                qtyByProduct.merge(line.productId(), line.quantity(), Integer::sum);
            }
        }
        recipeService.deductForSoldItems(tenantId, ticketFolio, qtyByProduct, userId);
    }

    private TicketItemSnapshot toSnapshot(OrderItem item, int qty) {
        BigDecimal lineSubtotal = item.getUnitPrice()
                .multiply(BigDecimal.valueOf(qty))
                .setScale(2, RoundingMode.HALF_UP);
        String label = item.getProductName();
        if (item.getModifiers() != null && !item.getModifiers().isEmpty()) {
            String mods = item.getModifiers().stream()
                    .map(com.callejon9.order.domain.OrderItemModifier::optionName)
                    .collect(Collectors.joining(", "));
            label = label + " (" + mods + ")";
        }
        return new TicketItemSnapshot(item.getProductId(), label, item.getUnitPrice(), qty, lineSubtotal);
    }
}
