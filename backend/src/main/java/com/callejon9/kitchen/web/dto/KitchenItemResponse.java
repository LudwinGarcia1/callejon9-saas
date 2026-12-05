package com.callejon9.kitchen.web.dto;

import com.callejon9.catalog.domain.PrepStation;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderItemModifier;
import java.util.List;
import java.util.UUID;

public record KitchenItemResponse(
        UUID id,
        UUID orderId,
        UUID productId,
        String productName,
        int quantity,
        String kitchenStatus,
        String notes,
        List<OrderItemModifier> modifiers,
        String prepStation) {

    public KitchenItemResponse(
            UUID id,
            UUID orderId,
            UUID productId,
            String productName,
            int quantity,
            String kitchenStatus,
            String notes) {
        this(id, orderId, productId, productName, quantity, kitchenStatus, notes, List.of(), PrepStation.KITCHEN.name());
    }

    public static KitchenItemResponse from(OrderItem item) {
        return new KitchenItemResponse(
                item.getId(),
                item.getOrderId(),
                item.getProductId(),
                item.getProductName(),
                item.getQuantity(),
                item.getKitchenStatus().name(),
                item.getNotes(),
                item.getModifiers() != null ? item.getModifiers() : List.of(),
                (item.getPrepStation() != null ? item.getPrepStation() : PrepStation.KITCHEN).name());
    }
}
