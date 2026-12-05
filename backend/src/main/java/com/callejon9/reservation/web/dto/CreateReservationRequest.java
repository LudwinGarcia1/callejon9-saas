package com.callejon9.reservation.web.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record CreateReservationRequest(
        @Pattern(regexp = "^(|RESERVATION|WAITLIST)$", message = "entryType debe ser RESERVATION o WAITLIST") String entryType,
        @NotBlank @Size(max = 120) String customerName,
        @NotBlank @Size(max = 40) String customerPhone,
        @Min(1) @Max(30) int partySize,
        @Pattern(regexp = "^(|\\d{4}-\\d{2}-\\d{2})$", message = "reservedDate debe usar formato YYYY-MM-DD") String reservedDate,
        @Pattern(regexp = "^(|([01]\\d|2[0-3]):[0-5]\\d)$", message = "reservedTime debe usar formato HH:mm") String reservedTime,
        UUID tableId,
        @Size(max = 300) String notes) {
}
