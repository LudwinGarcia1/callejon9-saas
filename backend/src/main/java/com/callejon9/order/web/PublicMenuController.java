package com.callejon9.order.web;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.repository.CategoryRepository;
import com.callejon9.catalog.repository.ProductRepository;
import com.callejon9.catalog.web.dto.CategoryResponse;
import com.callejon9.catalog.web.dto.ProductResponse;
import com.callejon9.order.domain.KitchenItemStatus;
import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderStatus;
import com.callejon9.order.event.OrderSentToKitchenEvent;
import com.callejon9.order.event.WaiterCalledEvent;
import com.callejon9.order.repository.OrderItemRepository;
import com.callejon9.order.repository.OrderRepository;
import com.callejon9.order.service.FolioGenerator;
import com.callejon9.order.service.OrderWithItems;
import com.callejon9.order.service.ProductCompanionService;
import com.callejon9.order.service.WaiterCallRegistry;
import com.callejon9.order.service.WaiterCallThrottle;
import com.callejon9.order.web.dto.AddOrderItemsRequest;
import com.callejon9.order.web.dto.OrderResponse;
import com.callejon9.order.web.dto.PublicCatalogResponse;
import com.callejon9.order.web.dto.PublicRestaurantTablesResponse;
import com.callejon9.order.web.dto.WaiterCallReason;
import com.callejon9.order.web.dto.WaiterCallResponse;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import com.callejon9.table.domain.RestaurantTable;
import com.callejon9.table.domain.TableStatus;
import com.callejon9.table.repository.RestaurantTableRepository;
import com.callejon9.tenancy.TenantContext;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Endpoints publicos para autoservicio del comensal mediante codigo QR en mesa.
 * No requiere sesion ni credenciales: el slug identifica al tenant y
 * {@link TenantContext#callAs} encapsula las consultas dentro del tenant_id correspondiente.
 *
 * <p>Las transacciones se abren con {@link TransactionTemplate} DENTRO de
 * {@code callAs}, igual que en {@code AuthService}: el tenant se conoce a mitad
 * del metodo, y {@code TenantAwareTransactionManager} lo publica a PostgreSQL
 * solo al abrir la transaccion. Con {@code @Transactional} en el metodo, la
 * transaccion se abriria sin tenant y RLS no devolveria ninguna fila.
 */
@RestController
@RequestMapping("/api/v1/public")
public class PublicMenuController {

    private static final Logger log = LoggerFactory.getLogger(PublicMenuController.class);

    /** Ventana de ventas con que se calcula «Popular» en el menu QR. */
    static final Duration POPULAR_WINDOW = Duration.ofDays(30);

    /** Cuantos productos marca el menu QR como «Popular». */
    static final int POPULAR_LIMIT = 5;

    /** Una comanda en estos estados sigue sin cobrar: la mesa tiene cuenta abierta. */
    private static final List<OrderStatus> OPEN_ORDER_STATUSES =
            List.of(OrderStatus.NEW, OrderStatus.SENT, OrderStatus.READY);

    private final TenantRepository tenantRepository;
    private final CategoryRepository categoryRepository;
    private final ProductRepository productRepository;
    private final RestaurantTableRepository tableRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final FolioGenerator folioGenerator;
    private final ApplicationEventPublisher eventPublisher;
    private final TransactionTemplate transactionTemplate;
    private final WaiterCallThrottle waiterCallThrottle;
    private final WaiterCallRegistry waiterCallRegistry;
    private final ProductCompanionService companionService;

    public PublicMenuController(
            TenantRepository tenantRepository,
            CategoryRepository categoryRepository,
            ProductRepository productRepository,
            RestaurantTableRepository tableRepository,
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            FolioGenerator folioGenerator,
            ApplicationEventPublisher eventPublisher,
            TransactionTemplate transactionTemplate,
            WaiterCallThrottle waiterCallThrottle,
            WaiterCallRegistry waiterCallRegistry,
            ProductCompanionService companionService) {
        this.tenantRepository = tenantRepository;
        this.categoryRepository = categoryRepository;
        this.productRepository = productRepository;
        this.tableRepository = tableRepository;
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.folioGenerator = folioGenerator;
        this.eventPublisher = eventPublisher;
        this.transactionTemplate = transactionTemplate;
        this.waiterCallThrottle = waiterCallThrottle;
        this.waiterCallRegistry = waiterCallRegistry;
        this.companionService = companionService;
    }

    /**
     * Menu del QR. Marca como «Popular» los {@link #POPULAR_LIMIT} productos
     * activos con mas unidades cobradas en los ultimos {@link #POPULAR_WINDOW}:
     * sale de las ventas reales, no de una marca que alguien tenga que poner.
     */
    @GetMapping("/{slug}/catalog")
    public PublicCatalogResponse getCatalog(@PathVariable String slug) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));

        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            List<CategoryResponse> categories = categoryRepository.findAllByOrderBySortOrderAscNameAsc().stream()
                    .map(CategoryResponse::from)
                    .toList();
            List<ProductResponse> products = productRepository.findByActiveTrueOrderByName().stream()
                    .map(ProductResponse::from)
                    .toList();
            Set<UUID> activeIds = products.stream().map(ProductResponse::id).collect(Collectors.toSet());
            // Se piden de mas porque algunos de los mas vendidos pueden estar dados de baja.
            List<UUID> popular = orderItemRepository
                    .bestSellingProductIds(Instant.now().minus(POPULAR_WINDOW), PageRequest.of(0, POPULAR_LIMIT * 4))
                    .stream()
                    .filter(activeIds::contains)
                    .limit(POPULAR_LIMIT)
                    .toList();

            return new PublicCatalogResponse(tenant.getName(), tenant.getSlug(), categories, products, popular,
                    companionService.companions(tenant.getId(), activeIds));
        }));
    }

    /**
     * Mesas activas del restaurante, para la portada {@code /m/{slug}}: el
     * comensal que no escaneo el QR de su mesa elige ahi su numero. Una mesa
     * dada de baja no aparece, porque su menu la rechazaria.
     */
    @GetMapping("/{slug}/tables")
    public PublicRestaurantTablesResponse getTables(@PathVariable String slug) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));

        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status ->
                new PublicRestaurantTablesResponse(tenant.getName(), tenant.getSlug(),
                        tableRepository.findByActiveTrueOrderByNumber().stream()
                                .map(RestaurantTable::getNumber)
                                .toList())));
    }

    @PostMapping("/{slug}/tables/{tableNumber}/orders")
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse createTableOrder(
            @PathVariable String slug,
            @PathVariable int tableNumber,
            @Valid @RequestBody AddOrderItemsRequest request) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));

        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            RestaurantTable table = tableRepository.findByNumber(tableNumber)
                    .orElseThrow(() -> new ResourceNotFoundException("La mesa " + tableNumber + " no existe."));

            if (!table.isActive()) {
                throw new BusinessRuleException("La mesa " + tableNumber + " esta inactiva.");
            }

            Order order = orderRepository.findFirstByTableIdAndStatusInOrderByOpenedAtDesc(table.getId(), OPEN_ORDER_STATUSES)
                    .orElseGet(() -> {
                        if (table.getStatus() == TableStatus.FREE) {
                            table.setStatus(TableStatus.OCCUPIED);
                            tableRepository.save(table);
                        }
                        Instant now = Instant.now();
                        Order newOrder = Order.builder()
                                .folio(folioGenerator.next())
                                .tableId(table.getId())
                                .guestCount(1)
                                .status(OrderStatus.NEW)
                                .total(BigDecimal.ZERO)
                                .openedAt(now)
                                .build();
                        return orderRepository.save(newOrder);
                    });

            Instant now = Instant.now();
            List<OrderItem> itemsToSave = request.items().stream()
                    .map(itemReq -> {
                        Product product = productRepository.findById(itemReq.productId())
                                .orElseThrow(() -> new ResourceNotFoundException("El producto no existe."));
                        if (!product.isActive()) {
                            throw new BusinessRuleException("El producto " + product.getName() + " no esta disponible.");
                        }
                        return OrderItem.builder()
                                .orderId(order.getId())
                                .productId(product.getId())
                                .productName(product.getName())
                                .unitPrice(product.getPrice())
                                .quantity(itemReq.quantity())
                                .kitchenStatus(KitchenItemStatus.PENDING)
                                .notes(itemReq.notes())
                                .orderedAt(now)
                                .build();
                    })
                    .toList();

            orderItemRepository.saveAll(itemsToSave);

            List<OrderItem> allItems = orderItemRepository.findByOrderIdOrderByOrderedAt(order.getId());
            BigDecimal total = allItems.stream()
                    .map(it -> it.getUnitPrice().multiply(BigDecimal.valueOf(it.getQuantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            order.setTotal(total);
            order.setStatus(OrderStatus.SENT);
            if (order.getSentToKitchenAt() == null) {
                order.setSentToKitchenAt(now);
            }
            orderRepository.save(order);

            OrderWithItems orderWithItems = new OrderWithItems(order, allItems);
            eventPublisher.publishEvent(new OrderSentToKitchenEvent(tenant.getId(), OrderResponse.from(orderWithItems)));

            log.info("Comanda auto-pedido creada por QR: folio={} tenant={} mesa={} total={}",
                    order.getFolio(), slug, tableNumber, total);

            return OrderResponse.from(orderWithItems);
        }));
    }

    /**
     * Avisa al personal del restaurante que una mesa llama al mesero. El aviso
     * viaja como {@link WaiterCalledEvent} y el canal en tiempo real lo
     * entrega al confirmarse la transaccion. Ademas queda en
     * {@link WaiterCallRegistry} hasta que la atiendan, para las pantallas que
     * no estaban conectadas en ese instante. Una mesa que ya llamo dentro de
     * {@link WaiterCallThrottle#WINDOW} recibe la misma respuesta, pero no
     * genera un aviso nuevo.
     */
    @PostMapping("/{slug}/tables/{tableNumber}/call-waiter")
    public Map<String, Object> callWaiter(
            @PathVariable String slug,
            @PathVariable int tableNumber) {
        return notifyStaff(slug, tableNumber, WaiterCallReason.WAITER,
                "Mesero notificado para la Mesa " + tableNumber);
    }

    /**
     * «Cuenta» desde el menu QR: avisa al mesero que la mesa pide la cuenta,
     * por la misma via que {@link #callWaiter}. Solo procede con una comanda
     * abierta; sin ella no hay ticket que llevar y nadie recibe el aviso.
     */
    @PostMapping("/{slug}/tables/{tableNumber}/request-bill")
    public Map<String, Object> requestBill(
            @PathVariable String slug,
            @PathVariable int tableNumber) {
        return notifyStaff(slug, tableNumber, WaiterCallReason.BILL,
                "El mesero llevara la cuenta a la Mesa " + tableNumber);
    }

    private Map<String, Object> notifyStaff(String slug, int tableNumber, WaiterCallReason reason, String message) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));

        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            RestaurantTable table = tableRepository.findByNumber(tableNumber)
                    .orElseThrow(() -> new ResourceNotFoundException("La mesa " + tableNumber + " no existe."));
            if (!table.isActive()) {
                throw new BusinessRuleException("La mesa " + tableNumber + " esta inactiva.");
            }
            if (reason == WaiterCallReason.BILL && orderRepository
                    .findFirstByTableIdAndStatusInOrderByOpenedAtDesc(table.getId(), OPEN_ORDER_STATUSES)
                    .isEmpty()) {
                throw new BusinessRuleException("La mesa " + tableNumber + " no tiene una cuenta abierta.");
            }

            Instant now = Instant.now();
            WaiterCallResponse call = waiterCallRegistry.register(tenant.getId(),
                    new WaiterCallResponse(table.getId(), table.getNumber(), now, reason));
            if (waiterCallThrottle.tryAcquire(tenant.getId(), table.getNumber(), reason, now)) {
                eventPublisher.publishEvent(new WaiterCalledEvent(tenant.getId(), call));
            }
            log.info("Aviso al mesero: tenant={} mesa={} motivo={}", slug, table.getNumber(), reason);
            return Map.<String, Object>of(
                    "success", true,
                    "message", message,
                    "tableNumber", tableNumber
            );
        }));
    }
}
