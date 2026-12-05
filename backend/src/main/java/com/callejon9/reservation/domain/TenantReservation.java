package com.callejon9.reservation.domain;

import java.time.Instant;
import java.util.UUID;

/**
 * Registro de reservacion en linea o entrada en lista de espera (Waitlist)
 * almacenado de forma aislada dentro del tenant.
 */
public record TenantReservation(
        String id,
        String code,
        ReservationEntryType entryType,
        String customerName,
        String customerPhone,
        int partySize,
        String reservedDate,
        String reservedTime,
        ReservationStatus status,
        UUID tableId,
        Integer tableNumber,
        String notes,
        Instant createdAt) {
}
