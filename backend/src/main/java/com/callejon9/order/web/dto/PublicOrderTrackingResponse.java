package com.callejon9.order.web.dto;

import java.time.Instant;
import java.util.List;

/**
 * Lo que ve el comensal al seguir su pedido. Sin precios, sin personal y sin
 * ids internos: solo platillos, en que paso van y cuando se espera que esten.
 */
public record PublicOrderTrackingResponse(
        String restaurantName,
        String folio,
        Integer tableNumber,
        TrackingStage stage,
        Instant placedAt,
        /** Null cuando ya no queda nada en cocina o el pedido se cancelo. */
        Instant estimatedReadyAt,
        /** Verdadero si algun platillo aun no tiene historial propio suficiente. */
        boolean approximate,
        /** Platillos del historial que respaldan la estimacion. */
        long basedOnSamples,
        List<Item> items,
        Instant updatedAt) {

    public enum TrackingStage { RECEIVED, PREPARING, READY, DELIVERED, CANCELED }

    public record Item(String name, int quantity, String status) {
    }
}
