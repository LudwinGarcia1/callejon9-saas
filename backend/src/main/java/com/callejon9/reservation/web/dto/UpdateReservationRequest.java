package com.callejon9.reservation.web.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record UpdateReservationRequest(
        @Pattern(regexp = "^(|PENDING|CONFIRMED|WAITING|NOTIFIED|SEATED|CANCELED)$", message = "Estado de reservación inválido") String status,
        UUID tableId,
        Boolean clearTable,
        @Size(max = 300) String notes) {
}
