package com.callejon9.order.web;

import com.callejon9.catalog.domain.Category;
import com.callejon9.catalog.domain.PrepStation;
import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.repository.CategoryRepository;
import com.callejon9.catalog.repository.ProductRepository;
import com.callejon9.catalog.service.RecipeService;
import com.callejon9.catalog.web.dto.CategoryResponse;
import com.callejon9.catalog.web.dto.ProductResponse;
import com.callejon9.inventory.domain.InventoryItem;
import com.callejon9.marketing.service.MarketingService;
import com.callejon9.order.domain.KitchenItemStatus;
import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderStatus;
import com.callejon9.order.domain.OrderType;
import com.callejon9.order.event.OrderSentToKitchenEvent;
import com.callejon9.order.event.WaiterCalledEvent;
import com.callejon9.order.repository.OrderItemRepository;
import com.callejon9.order.repository.OrderRepository;
import com.callejon9.order.service.FolioGenerator;
import com.callejon9.order.service.ModifierPricing;
import com.callejon9.order.service.OrderWithItems;
import com.callejon9.order.service.WaiterCallThrottle;
import com.callejon9.order.web.dto.AddOrderItemsRequest;
import com.callejon9.order.web.dto.CreateTakeoutOrderRequest;
import com.callejon9.order.web.dto.OrderResponse;
import com.callejon9.order.web.dto.PublicBrandingResponse;
import com.callejon9.order.web.dto.PublicCatalogResponse;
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
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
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
    private final RecipeService recipeService;
    private final MarketingService marketingService;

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
            WaiterCallThrottle waiterCallThrottle) {
        this(tenantRepository, categoryRepository, productRepository, tableRepository,
                orderRepository, orderItemRepository, folioGenerator, eventPublisher,
                transactionTemplate, waiterCallThrottle, null, null);
    }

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
            RecipeService recipeService) {
        this(tenantRepository, categoryRepository, productRepository, tableRepository,
                orderRepository, orderItemRepository, folioGenerator, eventPublisher,
                transactionTemplate, waiterCallThrottle, recipeService, null);
    }

    @Autowired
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
            RecipeService recipeService,
            MarketingService marketingService) {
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
        this.recipeService = recipeService;
        this.marketingService = marketingService;
    }

    @GetMapping("/{slug}/branding")
    public PublicBrandingResponse getBranding(@PathVariable String slug) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .filter(Tenant::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));
        return PublicBrandingResponse.from(tenant);
    }

    @GetMapping("/{slug}/catalog")
    public PublicCatalogResponse getCatalog(@PathVariable String slug) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));

        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            List<CategoryResponse> categories = categoryRepository.findAllByOrderBySortOrderAscNameAsc().stream()
                    .map(CategoryResponse::from)
                    .toList();
            Map<UUID, InventoryItem> inventoryById = recipeService != null ? recipeService.loadInventoryMap() : Map.of();
            List<ProductResponse> products = productRepository.findByActiveTrueOrderByName().stream()
                    .map(p -> recipeService != null
                            ? ProductResponse.from(p, recipeService.evaluate(p, inventoryById))
                            : ProductResponse.from(p))
                    .toList();
            List<Integer> activeTables = tableRepository.findByActiveTrueOrderByNumber().stream()
                    .map(RestaurantTable::getNumber)
                    .toList();

            return new PublicCatalogResponse(
                    tenant.getName(),
                    tenant.getSlug(),
                    categories,
                    products,
                    tenant.getBrandHue(),
                    tenant.getBrandChroma(),
                    tenant.getBrandHueDark(),
                    tenant.getBrandChromaDark(),
                    tenant.getThemeMode(),
                    tenant.getDisplayFont(),
                    tenant.getMenuLayout(),
                    tenant.getCornerRadius(),
                    tenant.getSurfaceMood(),
                    tenant.getSlogan(),
                    tenant.getLogoUrl(),
                    tenant.getBannerUrl(),
                    tenant.getPromoBannerText(),
                    tenant.getInstagramHandle(),
                    tenant.getWhatsappNumber(),
                    tenant.getWifiSsid(),
                    tenant.getWifiPassword(),
                    tenant.getStoryText(),
                    tenant.getOpeningHours(),
                    tenant.getAddress(),
                    tenant.getGoogleMapsUrl(),
                    tenant.getPhoneNumber(),
                    activeTables,
                    tenant.getTimezone(),
                    tenant.getGoogleReviewsUrl(),
                    tenant.getCurrencyCode(),
                    tenant.getTipPresets(),
                    tenant.getSeasonalTheme(),
                    tenant.isPickupEnabled(),
                    tenant.isDeliveryEnabled(),
                    tenant.getDeliveryFee(),
                    tenant.isBilingualMenuEnabled(),
                    tenant.isReservationsEnabled(),
                    tenant.isLoyaltyEnabled(),
                    Math.max(2, tenant.getLoyaltyStampsTarget()),
                    tenant.getLoyaltyRewardTitle() != null
                            ? tenant.getLoyaltyRewardTitle()
                            : "Postre o bebida de cortesía");
        }));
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

            List<OrderStatus> openStatuses = List.of(OrderStatus.NEW, OrderStatus.SENT, OrderStatus.READY);
            Order order = orderRepository.findFirstByTableIdAndStatusInOrderByOpenedAtDesc(table.getId(), openStatuses)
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
            Map<UUID, InventoryItem> inventoryById = recipeService != null ? recipeService.loadInventoryMap() : Map.of();
            List<OrderItem> itemsToSave = request.items().stream()
                    .map(itemReq -> {
                        Product product = productRepository.findById(itemReq.productId())
                                .orElseThrow(() -> new ResourceNotFoundException("El producto no existe."));
                        if (!product.isActive()) {
                            throw new BusinessRuleException("El producto " + product.getName() + " no esta disponible.");
                        }
                        if (recipeService != null && recipeService.evaluate(product, inventoryById).soldOut()) {
                            throw new BusinessRuleException("El platillo '" + product.getName() + "' está agotado por falta de insumos.");
                        }
                        ModifierPricing.ResolvedModifiers resolved =
                                ModifierPricing.resolve(product, itemReq.modifierOptionIds());
                        return OrderItem.builder()
                                .orderId(order.getId())
                                .productId(product.getId())
                                .productName(product.getName())
                                .unitPrice(product.getPrice().add(resolved.extraUnitPrice()))
                                .quantity(itemReq.quantity())
                                .modifiers(resolved.modifiers())
                                .kitchenStatus(KitchenItemStatus.PENDING)
                                .prepStation(resolveStation(product))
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
     * entrega al confirmarse la transaccion. Una mesa que ya llamo dentro de
     * {@link WaiterCallThrottle#WINDOW} recibe la misma respuesta, pero no
     * genera un aviso nuevo.
     */
    @PostMapping("/{slug}/tables/{tableNumber}/call-waiter")
    public Map<String, Object> callWaiter(
            @PathVariable String slug,
            @PathVariable int tableNumber) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));

        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            RestaurantTable table = tableRepository.findByNumber(tableNumber)
                    .orElseThrow(() -> new ResourceNotFoundException("La mesa " + tableNumber + " no existe."));
            if (!table.isActive()) {
                throw new BusinessRuleException("La mesa " + tableNumber + " esta inactiva.");
            }

            Instant now = Instant.now();
            if (waiterCallThrottle.tryAcquire(tenant.getId(), table.getNumber(), now)) {
                eventPublisher.publishEvent(new WaiterCalledEvent(tenant.getId(),
                        new WaiterCallResponse(table.getId(), table.getNumber(), now)));
            }
            log.info("Llamada a mesero: tenant={} mesa={}", slug, table.getNumber());
            return Map.<String, Object>of(
                    "success", true,
                    "message", "Mesero notificado para la Mesa " + tableNumber,
                    "tableNumber", tableNumber
            );
        }));
    }

    /**
     * Crea una orden publica Para Llevar (PICKUP) o a Domicilio (DELIVERY) desde
     * el micro-sitio (/m/[slug]), enviandola de inmediato al KDS de cocina sin
     * comisiones de intermediarios.
     */
    @PostMapping("/{slug}/takeout-orders")
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse createTakeoutOrder(
            @PathVariable String slug,
            @Valid @RequestBody CreateTakeoutOrderRequest request) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .filter(Tenant::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));

        OrderType orderType = OrderType.valueOf(request.orderType());
        if (orderType == OrderType.PICKUP && !tenant.isPickupEnabled()) {
            throw new BusinessRuleException("Este restaurante no tiene activos los pedidos Para Llevar.");
        }
        if (orderType == OrderType.DELIVERY) {
            if (!tenant.isDeliveryEnabled()) {
                throw new BusinessRuleException("Este restaurante no tiene activos los pedidos a Domicilio.");
            }
            if (request.deliveryAddress() == null || request.deliveryAddress().isBlank()) {
                throw new BusinessRuleException("Ingresa la dirección de entrega para pedidos a domicilio.");
            }
        }

        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            Instant now = Instant.now();
            Order order = orderRepository.save(Order.builder()
                    .folio(folioGenerator.next())
                    .tableId(null)
                    .guestCount(1)
                    .status(OrderStatus.SENT)
                    .orderType(orderType)
                    .customerName(request.customerName().trim())
                    .customerPhone(request.customerPhone().trim())
                    .deliveryAddress(orderType == OrderType.DELIVERY ? request.deliveryAddress().trim() : null)
                    .pickupNotes(request.notes() != null && !request.notes().isBlank() ? request.notes().trim() : null)
                    .total(BigDecimal.ZERO)
                    .openedAt(now)
                    .sentToKitchenAt(now)
                    .build());

            List<OrderItem> itemsToSave = new java.util.ArrayList<>();
            Map<UUID, InventoryItem> inventoryById = recipeService != null ? recipeService.loadInventoryMap() : Map.of();
            for (var itemReq : request.items()) {
                Product product = productRepository.findById(itemReq.productId())
                        .orElseThrow(() -> new ResourceNotFoundException("El producto no existe."));
                if (!product.isActive()) {
                    throw new BusinessRuleException("El producto " + product.getName() + " no esta disponible.");
                }
                if (recipeService != null && recipeService.evaluate(product, inventoryById).soldOut()) {
                    throw new BusinessRuleException("El platillo '" + product.getName() + "' está agotado por falta de insumos.");
                }
                ModifierPricing.ResolvedModifiers resolved =
                        ModifierPricing.resolve(product, itemReq.modifierOptionIds());
                itemsToSave.add(OrderItem.builder()
                        .orderId(order.getId())
                        .productId(product.getId())
                        .productName(product.getName())
                        .unitPrice(product.getPrice().add(resolved.extraUnitPrice()))
                        .quantity(itemReq.quantity())
                        .modifiers(resolved.modifiers())
                        .kitchenStatus(KitchenItemStatus.PENDING)
                        .prepStation(resolveStation(product))
                        .notes(itemReq.notes())
                        .orderedAt(now)
                        .build());
            }

            BigDecimal itemsSubtotal = itemsToSave.stream()
                    .map(it -> it.getUnitPrice().multiply(BigDecimal.valueOf(it.getQuantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            if (orderType == OrderType.DELIVERY
                    && tenant.getDeliveryFee() != null
                    && tenant.getDeliveryFee().compareTo(BigDecimal.ZERO) > 0) {
                itemsToSave.add(OrderItem.builder()
                        .orderId(order.getId())
                        .productId(null)
                        .productName("Costo de envío a domicilio")
                        .unitPrice(tenant.getDeliveryFee())
                        .quantity(1)
                        .kitchenStatus(KitchenItemStatus.DELIVERED)
                        .orderedAt(now)
                        .build());
            }

            MarketingService.AppliedCoupon appliedCoupon = (marketingService != null
                    && request.couponCode() != null && !request.couponCode().isBlank())
                    ? marketingService.consumeCoupon(tenant.getId(), request.couponCode(), itemsSubtotal)
                    : MarketingService.AppliedCoupon.NONE;

            orderItemRepository.saveAll(itemsToSave);
            List<OrderItem> allItems = orderItemRepository.findByOrderIdOrderByOrderedAt(order.getId());
            BigDecimal grossTotal = allItems.stream()
                    .map(it -> it.getUnitPrice().multiply(BigDecimal.valueOf(it.getQuantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal total = grossTotal.subtract(appliedCoupon.discountAmount()).max(BigDecimal.ZERO);

            order.setCouponCode(appliedCoupon.code());
            order.setDiscountAmount(appliedCoupon.discountAmount());
            order.setTotal(total);
            orderRepository.save(order);

            if (marketingService != null) {
                try {
                    marketingService.earnStamp(tenant.getId(), request.customerPhone(), request.customerName(), total);
                } catch (Exception ex) {
                    log.debug("No se pudo acreditar sello de lealtad para orden {}: {}", order.getFolio(), ex.getMessage());
                }
            }

            OrderWithItems orderWithItems = new OrderWithItems(order, allItems);
            eventPublisher.publishEvent(new OrderSentToKitchenEvent(tenant.getId(), OrderResponse.from(orderWithItems)));
            log.info("Orden {} creada desde micro-sitio: folio={} tenant={} cliente={} total={} cupon={}",
                    orderType, order.getFolio(), slug, order.getCustomerName(), total, appliedCoupon.code());
            return OrderResponse.from(orderWithItems);
        }));
    }

    /** Seguimiento en vivo del estado de un pedido Pick-up / Domicilio por folio. */
    @GetMapping("/{slug}/takeout-orders/{folio}")
    public OrderResponse getTakeoutOrderStatus(
            @PathVariable String slug,
            @PathVariable String folio) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .filter(Tenant::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));
        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            Order order = orderRepository.findByFolio(folio)
                    .orElseThrow(() -> new ResourceNotFoundException("No se encontró el pedido '" + folio + "'."));
            List<OrderItem> items = orderItemRepository.findByOrderIdOrderByOrderedAt(order.getId());
            return OrderResponse.from(new OrderWithItems(order, items));
        }));
    }

    private PrepStation resolveStation(Product product) {
        if (product.getCategoryId() == null) {
            return PrepStation.KITCHEN;
        }
        return categoryRepository.findById(product.getCategoryId())
                .map(Category::getPrepStation)
                .orElse(PrepStation.KITCHEN);
    }
}
