package com.callejon9.order.web.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Peticion publica desde el micro-sitio (/m/[slug]) para pedidos Para Llevar o Domicilio. */
public record CreateTakeoutOrderRequest(
        @NotBlank @Pattern(regexp = "^(PICKUP|DELIVERY)$", message = "orderType debe ser PICKUP o DELIVERY") String orderType,
        @NotBlank @Size(max = 120) String customerName,
        @NotBlank @Size(max = 40) String customerPhone,
        @Size(max = 300) String deliveryAddress,
        @Size(max = 300) String notes,
        @NotEmpty @Valid List<AddOrderItemRequest> items,
        @Size(max = 40) String couponCode) {

    public CreateTakeoutOrderRequest(
            String orderType,
            String customerName,
            String customerPhone,
            String deliveryAddress,
            String notes,
            List<AddOrderItemRequest> items) {
        this(orderType, customerName, customerPhone, deliveryAddress, notes, items, null);
    }
}
