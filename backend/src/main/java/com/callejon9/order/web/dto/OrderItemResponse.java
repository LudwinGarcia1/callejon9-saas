package com.callejon9.order.web.dto;

import com.callejon9.catalog.domain.PrepStation;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.domain.OrderItemModifier;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record OrderItemResponse(
        UUID id,
        UUID productId,
        String productName,
        BigDecimal unitPrice,
        int quantity,
        int paidQuantity,
        String kitchenStatus,
        String notes,
        List<OrderItemModifier> modifiers,
        String prepStation) {

    public static OrderItemResponse from(OrderItem item) {
        return new OrderItemResponse(
                item.getId(),
                item.getProductId(),
                item.getProductName(),
                item.getUnitPrice(),
                item.getQuantity(),
                item.getPaidQuantity(),
                item.getKitchenStatus().name(),
                item.getNotes(),
                item.getModifiers() != null ? item.getModifiers() : List.of(),
                (item.getPrepStation() != null ? item.getPrepStation() : PrepStation.KITCHEN).name());
    }
}
