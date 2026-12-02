package com.callejon9.order.service;

import com.callejon9.order.domain.KitchenItemStatus;
import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderStatus;
import com.callejon9.order.repository.OrderItemRepository;
import com.callejon9.order.repository.OrderRepository;
import com.callejon9.order.web.dto.PublicOrderTrackingResponse;
import com.callejon9.order.web.dto.PublicOrderTrackingResponse.Item;
import com.callejon9.order.web.dto.PublicOrderTrackingResponse.TrackingStage;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.shared.error.ResourceNotFoundException;
import com.callejon9.table.domain.RestaurantTable;
import com.callejon9.table.repository.RestaurantTableRepository;
import com.callejon9.tenancy.TenantContext;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Seguimiento publico de un pedido por su token (sin sesion). El restaurante
 * se resuelve por su slug y la orden se lee con ese tenant publicado: un token
 * valido de otro restaurante no se encuentra, porque RLS la oculta.
 */
@Service
public class OrderTrackingService {

    private static final String NOT_FOUND = "No encontramos ese pedido.";

    private final TenantRepository tenantRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final RestaurantTableRepository tableRepository;
    private final PreparationTimeEstimator estimator;
    private final TransactionTemplate readOnlyTransaction;
    private final Clock clock;

    @Autowired
    public OrderTrackingService(TenantRepository tenantRepository, OrderRepository orderRepository,
                                OrderItemRepository orderItemRepository, RestaurantTableRepository tableRepository,
                                PreparationTimeEstimator estimator, PlatformTransactionManager transactionManager) {
        this(tenantRepository, orderRepository, orderItemRepository, tableRepository, estimator,
                transactionManager, Clock.systemUTC());
    }

    OrderTrackingService(TenantRepository tenantRepository, OrderRepository orderRepository,
                         OrderItemRepository orderItemRepository, RestaurantTableRepository tableRepository,
                         PreparationTimeEstimator estimator, PlatformTransactionManager transactionManager,
                         Clock clock) {
        this.tenantRepository = tenantRepository;
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.tableRepository = tableRepository;
        this.estimator = estimator;
        this.readOnlyTransaction = new TransactionTemplate(transactionManager);
        this.readOnlyTransaction.setReadOnly(true);
        this.clock = clock;
    }

    public PublicOrderTrackingResponse track(String slug, UUID token) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .filter(Tenant::isActive)
                .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));

        return TenantContext.callAs(tenant.getId(), () -> readOnlyTransaction.execute(status -> {
            Order order = orderRepository.findByTrackingToken(token)
                    .orElseThrow(() -> new ResourceNotFoundException(NOT_FOUND));
            List<OrderItem> items = orderItemRepository.findByOrderIdOrderByOrderedAt(order.getId());
            Integer tableNumber = order.getTableId() == null ? null
                    : tableRepository.findById(order.getTableId()).map(RestaurantTable::getNumber).orElse(null);

            Instant now = clock.instant();
            TrackingStage stage = stageOf(order, items);
            PreparationTimeEstimator.Estimate estimate =
                    stage == TrackingStage.RECEIVED || stage == TrackingStage.PREPARING
                            ? estimator.estimate(order, items, now)
                            : new PreparationTimeEstimator.Estimate(null, 0, false);

            return new PublicOrderTrackingResponse(
                    tenant.getName(),
                    order.getFolio(),
                    tableNumber,
                    stage,
                    order.getSentToKitchenAt() != null ? order.getSentToKitchenAt() : order.getOpenedAt(),
                    estimate.readyAt(),
                    estimate.approximate(),
                    estimate.samples(),
                    items.stream()
                            .map(item -> new Item(item.getProductName(), item.getQuantity(),
                                    item.getKitchenStatus().name()))
                            .toList(),
                    now);
        }));
    }

    static TrackingStage stageOf(Order order, List<OrderItem> items) {
        if (order.getStatus() == OrderStatus.CANCELED) {
            return TrackingStage.CANCELED;
        }
        if (items.isEmpty()) {
            return TrackingStage.RECEIVED;
        }
        boolean allDelivered = items.stream().allMatch(i -> i.getKitchenStatus() == KitchenItemStatus.DELIVERED);
        if (allDelivered) {
            return TrackingStage.DELIVERED;
        }
        boolean allReady = items.stream().allMatch(i -> i.getKitchenStatus() == KitchenItemStatus.READY
                || i.getKitchenStatus() == KitchenItemStatus.DELIVERED);
        if (allReady) {
            return TrackingStage.READY;
        }
        boolean started = items.stream().anyMatch(i -> i.getKitchenStatus() != KitchenItemStatus.PENDING);
        return started ? TrackingStage.PREPARING : TrackingStage.RECEIVED;
    }
}
