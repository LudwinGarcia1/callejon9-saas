package com.callejon9.order.web.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Aviso de una mesa al mesero que el canal en tiempo real y
 * {@code GET /api/v1/waiter-calls} entregan a los meseros: la mesa, cuando
 * llamo y por que. No lleva datos del comensal porque no los hay.
 */
public record WaiterCallResponse(UUID tableId, int tableNumber, Instant calledAt, WaiterCallReason reason) {
}
