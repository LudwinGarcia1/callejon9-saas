package com.callejon9.reservation.web;

import com.callejon9.reservation.service.ReservationService;
import com.callejon9.reservation.web.dto.CreateReservationRequest;
import com.callejon9.reservation.web.dto.ReservationResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Endpoint publico para reservar mesa o unirse a lista de espera desde /m/[slug]. */
@RestController
@RequestMapping("/api/v1/public")
public class PublicReservationController {

    private final ReservationService reservationService;

    public PublicReservationController(ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    @PostMapping("/{slug}/reservations")
    @ResponseStatus(HttpStatus.CREATED)
    public ReservationResponse createPublic(
            @PathVariable String slug,
            @Valid @RequestBody CreateReservationRequest request) {
        return ReservationResponse.from(reservationService.createPublic(slug, request));
    }
}
