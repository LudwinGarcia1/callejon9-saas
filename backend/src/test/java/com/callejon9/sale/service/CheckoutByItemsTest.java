package com.callejon9.sale.service;

import com.callejon9.cashier.domain.CashSession;
import com.callejon9.cashier.repository.CashSessionRepository;
import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderItemModifier;
import com.callejon9.order.domain.OrderStatus;
import com.callejon9.order.repository.OrderItemRepository;
import com.callejon9.order.repository.OrderRepository;
import com.callejon9.order.service.FolioGenerator;
import com.callejon9.sale.domain.PaymentMethod;
import com.callejon9.sale.domain.Sale;
import com.callejon9.sale.repository.PaymentRepository;
import com.callejon9.sale.repository.SaleRepository;
import com.callejon9.sale.web.dto.PaymentRequest;
import com.callejon9.sale.web.dto.SplitItemSelection;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.table.service.TableService;
import com.callejon9.ticket.domain.Ticket;
import com.callejon9.ticket.repository.TicketRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CheckoutByItemsTest {

    @Mock private OrderRepository orderRepository;
    @Mock private OrderItemRepository orderItemRepository;
    @Mock private SaleRepository saleRepository;
    @Mock private TicketRepository ticketRepository;
    @Mock private TableService tableService;
    @Mock private FolioGenerator folioGenerator;
    @Mock private PaymentRepository paymentRepository;
    @Mock private CashSessionRepository cashSessionRepository;

    private CheckoutService checkoutService;

    private UUID orderId;
    private UUID tableId;
    private UUID cashierId;
    private Order openOrder;
    private OrderItem tacosItem;
    private OrderItem drinksItem;

    @BeforeEach
    void setUp() {
        checkoutService = new CheckoutService(
                orderRepository,
                orderItemRepository,
                saleRepository,
                ticketRepository,
                tableService,
                folioGenerator,
                paymentRepository,
                cashSessionRepository);

        orderId = UUID.randomUUID();
        tableId = UUID.randomUUID();
        cashierId = UUID.randomUUID();

        openOrder = Order.builder()
                .folio("ORD-202612-001")
                .tableId(tableId)
                .status(OrderStatus.READY)
                .total(new BigDecimal("360.00"))
                .openedAt(Instant.now())
                .build();
        openOrder.setId(orderId);

        tacosItem = OrderItem.builder()
                .orderId(orderId)
                .productId(UUID.randomUUID())
                .productName("Tacos al Pastor")
                .unitPrice(new BigDecimal("120.00"))
                .quantity(2)
                .paidQuantity(0)
                .modifiers(List.of(new OrderItemModifier("Salsa", "Habanero", BigDecimal.ZERO)))
                .build();
        tacosItem.setId(UUID.randomUUID());

        drinksItem = OrderItem.builder()
                .orderId(orderId)
                .productId(UUID.randomUUID())
                .productName("Margarita")
                .unitPrice(new BigDecimal("120.00"))
                .quantity(1)
                .paidQuantity(0)
                .build();
        drinksItem.setId(UUID.randomUUID());
    }

    private void stubPersistence() {
        CashSession session = new CashSession();
        session.setId(UUID.randomUUID());
        when(cashSessionRepository.findOpenForCashierForUpdate(cashierId)).thenReturn(Optional.of(session));
        when(orderRepository.findForCheckout(orderId)).thenReturn(Optional.of(openOrder));
        when(orderItemRepository.findByOrderIdOrderByOrderedAt(orderId)).thenReturn(List.of(tacosItem, drinksItem));
        when(folioGenerator.next("TCK-")).thenReturn("TCK-202612-001");
        when(saleRepository.save(any(Sale.class))).thenAnswer(inv -> {
            Sale s = inv.getArgument(0);
            s.setId(UUID.randomUUID());
            return s;
        });
        when(ticketRepository.save(any(Ticket.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    @DisplayName("Cobro parcial por platillo emite ticket, incrementa paidQuantity y mantiene la mesa ocupada")
    void checkoutByItems_PartialKeepsOrderOpenAndTableOccupied() {
        stubPersistence();

        Ticket ticket = checkoutService.checkoutByItems(
                orderId,
                List.of(new SplitItemSelection(tacosItem.getId(), 1)),
                new BigDecimal("10"),
                List.of(new PaymentRequest(PaymentMethod.CARD, new BigDecimal("132.00"))),
                cashierId,
                null);

        assertThat(ticket.getSubtotal()).isEqualByComparingTo("120.00");
        assertThat(ticket.getTip()).isEqualByComparingTo("12.00");
        assertThat(ticket.getTotal()).isEqualByComparingTo("132.00");
        assertThat(ticket.getItemsSnapshot()).hasSize(1);
        assertThat(ticket.getItemsSnapshot().get(0).productName()).contains("Habanero");

        assertThat(tacosItem.getPaidQuantity()).isEqualTo(1);
        assertThat(drinksItem.getPaidQuantity()).isEqualTo(0);
        assertThat(openOrder.getStatus()).isEqualTo(OrderStatus.READY);
        verify(tableService, never()).free(any());
    }

    @Test
    @DisplayName("Cuando se liquida el último platillo pendiente, cierra la orden como PAID y libera la mesa")
    void checkoutByItems_FinalSplitClosesOrderAndFreesTable() {
        tacosItem.setPaidQuantity(1);
        stubPersistence();

        Ticket ticket = checkoutService.checkoutByItems(
                orderId,
                List.of(
                        new SplitItemSelection(tacosItem.getId(), 1),
                        new SplitItemSelection(drinksItem.getId(), 1)),
                BigDecimal.ZERO,
                List.of(new PaymentRequest(PaymentMethod.CASH, new BigDecimal("240.00"))),
                cashierId,
                null);

        assertThat(ticket.getSubtotal()).isEqualByComparingTo("240.00");
        assertThat(ticket.getTotal()).isEqualByComparingTo("240.00");
        assertThat(tacosItem.getPaidQuantity()).isEqualTo(2);
        assertThat(drinksItem.getPaidQuantity()).isEqualTo(1);
        assertThat(openOrder.getStatus()).isEqualTo(OrderStatus.PAID);
        verify(tableService).free(tableId);
    }

    @Test
    @DisplayName("Rechaza intentar cobrar más unidades que las pendientes")
    void checkoutByItems_RejectsOverPayingQuantity() {
        tacosItem.setPaidQuantity(1);
        when(orderRepository.findForCheckout(orderId)).thenReturn(Optional.of(openOrder));
        when(orderItemRepository.findByOrderIdOrderByOrderedAt(orderId)).thenReturn(List.of(tacosItem, drinksItem));

        assertThatThrownBy(() -> checkoutService.checkoutByItems(
                orderId,
                List.of(new SplitItemSelection(tacosItem.getId(), 2)),
                BigDecimal.ZERO,
                List.of(new PaymentRequest(PaymentMethod.CASH, new BigDecimal("240.00"))),
                cashierId,
                null))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("pendiente");
    }
}
