package com.callejon9.order.web.dto;

import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record OrderSummaryResponse(
        UUID id,
        String folio,
        UUID tableId,
        UUID waiterId,
        int guestCount,
        String status,
        BigDecimal total,
        Instant openedAt,
        String orderType,
        String customerName) {

    public static OrderSummaryResponse from(Order order) {
        String type = order.getOrderType() != null ? order.getOrderType().name() : OrderType.DINE_IN.name();
        return new OrderSummaryResponse(
                order.getId(),
                order.getFolio(),
                order.getTableId(),
                order.getWaiterId(),
                order.getGuestCount(),
                order.getStatus().name(),
                order.getTotal(),
                order.getOpenedAt(),
                type,
                order.getCustomerName());
    }
}
