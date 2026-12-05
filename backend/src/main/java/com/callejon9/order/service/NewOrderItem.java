package com.callejon9.order.service;

import java.util.List;
import java.util.UUID;

/** Comando de entrada para agregar un producto a una orden abierta. */
public record NewOrderItem(UUID productId, int quantity, String notes, List<String> modifierOptionIds) {

    public NewOrderItem(UUID productId, int quantity, String notes) {
        this(productId, quantity, notes, null);
    }
}
