package com.callejon9.kitchen.service;

import com.callejon9.catalog.domain.PrepStation;
import com.callejon9.order.domain.KitchenItemStatus;
import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderStatus;
import com.callejon9.order.repository.OrderItemRepository;
import com.callejon9.order.repository.OrderRepository;
import com.callejon9.order.service.OrderWithItems;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class KitchenStationsTest {

    @Mock private OrderRepository orderRepository;
    @Mock private OrderItemRepository orderItemRepository;
    @Mock private ApplicationEventPublisher eventPublisher;

    private KitchenService kitchenService;

    @BeforeEach
    void setUp() {
        kitchenService = new KitchenService(orderRepository, orderItemRepository, eventPublisher);
    }

    @Test
    @DisplayName("Filtra comandas y partidas por estación KDS (ej. BAR) sin mostrar órdenes de otras estaciones")
    void listSentOrders_FiltersByStation() {
        UUID order1Id = UUID.randomUUID();
        UUID order2Id = UUID.randomUUID();

        Order o1 = Order.builder().folio("ORD-1").status(OrderStatus.SENT).sentToKitchenAt(Instant.now()).build();
        o1.setId(order1Id);
        Order o2 = Order.builder().folio("ORD-2").status(OrderStatus.SENT).sentToKitchenAt(Instant.now()).build();
        o2.setId(order2Id);

        OrderItem taco = OrderItem.builder()
                .orderId(order1Id).productName("Tacos").unitPrice(BigDecimal.TEN).quantity(2)
                .kitchenStatus(KitchenItemStatus.PENDING).prepStation(PrepStation.KITCHEN).build();
        OrderItem margarita = OrderItem.builder()
                .orderId(order1Id).productName("Margarita").unitPrice(BigDecimal.TEN).quantity(1)
                .kitchenStatus(KitchenItemStatus.PENDING).prepStation(PrepStation.BAR).build();
        OrderItem steak = OrderItem.builder()
                .orderId(order2Id).productName("Rib Eye").unitPrice(BigDecimal.TEN).quantity(1)
                .kitchenStatus(KitchenItemStatus.PENDING).prepStation(PrepStation.GRILL).build();

        when(orderRepository.findByStatusOrderBySentToKitchenAtAsc(OrderStatus.SENT)).thenReturn(List.of(o1, o2));
        when(orderItemRepository.findByOrderIdOrderByOrderedAt(order1Id)).thenReturn(List.of(taco, margarita));
        when(orderItemRepository.findByOrderIdOrderByOrderedAt(order2Id)).thenReturn(List.of(steak));

        List<OrderWithItems> barOrders = kitchenService.listSentOrders(PrepStation.BAR);

        assertThat(barOrders).hasSize(1);
        assertThat(barOrders.get(0).order().getFolio()).isEqualTo("ORD-1");
        assertThat(barOrders.get(0).items()).hasSize(1);
        assertThat(barOrders.get(0).items().get(0).getProductName()).isEqualTo("Margarita");
    }
}
