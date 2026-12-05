package com.callejon9.reservation.web.dto;

import com.callejon9.reservation.domain.TenantReservation;
import java.time.Instant;
import java.util.UUID;

public record ReservationResponse(
        String id,
        String code,
        String entryType,
        String customerName,
        String customerPhone,
        int partySize,
        String reservedDate,
        String reservedTime,
        String status,
        UUID tableId,
        Integer tableNumber,
        String notes,
        Instant createdAt) {

    public static ReservationResponse from(TenantReservation r) {
        return new ReservationResponse(
                r.id(),
                r.code(),
                r.entryType().name(),
                r.customerName(),
                r.customerPhone(),
                r.partySize(),
                r.reservedDate(),
                r.reservedTime(),
                r.status().name(),
                r.tableId(),
                r.tableNumber(),
                r.notes(),
                r.createdAt());
    }
}
