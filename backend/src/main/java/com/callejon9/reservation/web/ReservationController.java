package com.callejon9.reservation.web;

import com.callejon9.reservation.service.ReservationService;
import com.callejon9.reservation.web.dto.CreateReservationRequest;
import com.callejon9.reservation.web.dto.ReservationResponse;
import com.callejon9.reservation.web.dto.UpdateReservationRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/reservations")
public class ReservationController {

    private final ReservationService reservationService;

    public ReservationController(ReservationService reservationService) {
        this.reservationService = reservationService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','WAITER','CASHIER')")
    public List<ReservationResponse> list() {
        return reservationService.listForCurrentTenant().stream()
                .map(ReservationResponse::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('ADMIN','WAITER','CASHIER')")
    public ReservationResponse create(@Valid @RequestBody CreateReservationRequest request) {
        return ReservationResponse.from(reservationService.createForCurrentTenant(request));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','WAITER','CASHIER')")
    public ReservationResponse update(
            @PathVariable String id,
            @Valid @RequestBody UpdateReservationRequest request) {
        return ReservationResponse.from(reservationService.updateForCurrentTenant(id, request));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN','WAITER')")
    public void delete(@PathVariable String id) {
        reservationService.deleteForCurrentTenant(id);
    }
}
