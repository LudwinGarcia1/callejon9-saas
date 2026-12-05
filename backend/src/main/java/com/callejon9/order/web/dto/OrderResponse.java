package com.callejon9.order.web.dto;

import com.callejon9.order.domain.OrderType;
import com.callejon9.order.service.OrderWithItems;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record OrderResponse(
        UUID id,
        String folio,
        UUID tableId,
        UUID waiterId,
        int guestCount,
        String status,
        BigDecimal total,
        Instant openedAt,
        Instant sentToKitchenAt,
        Instant closedAt,
        List<OrderItemResponse> items,
        String orderType,
        String customerName,
        String customerPhone,
        String deliveryAddress,
        String pickupNotes,
        String couponCode,
        BigDecimal discountAmount) {

    public static OrderResponse from(OrderWithItems orderWithItems) {
        var order = orderWithItems.order();
        var items = orderWithItems.items().stream().map(OrderItemResponse::from).toList();
        String type = order.getOrderType() != null ? order.getOrderType().name() : OrderType.DINE_IN.name();
        return new OrderResponse(
                order.getId(),
                order.getFolio(),
                order.getTableId(),
                order.getWaiterId(),
                order.getGuestCount(),
                order.getStatus().name(),
                order.getTotal(),
                order.getOpenedAt(),
                order.getSentToKitchenAt(),
                order.getClosedAt(),
                items,
                type,
                order.getCustomerName(),
                order.getCustomerPhone(),
                order.getDeliveryAddress(),
                order.getPickupNotes(),
                order.getCouponCode(),
                order.getDiscountAmount() != null ? order.getDiscountAmount() : BigDecimal.ZERO);
    }
}
