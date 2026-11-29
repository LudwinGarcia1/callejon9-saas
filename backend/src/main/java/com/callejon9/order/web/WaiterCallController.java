package com.callejon9.order.web;

import com.callejon9.order.service.WaiterCallRegistry;
import com.callejon9.order.web.dto.WaiterCallResponse;
import com.callejon9.tenancy.TenantContext;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Llamadas al mesero pendientes del restaurante de la sesion. Complementa el
 * topico en tiempo real: una pantalla que abre, reconecta o no logra conectar
 * recupera aqui las llamadas que no vio llegar.
 */
@RestController
@RequestMapping("/api/v1/waiter-calls")
public class WaiterCallController {

    private final WaiterCallRegistry registry;

    public WaiterCallController(WaiterCallRegistry registry) {
        this.registry = registry;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','WAITER')")
    public List<WaiterCallResponse> pending() {
        return registry.pending(TenantContext.require(), Instant.now());
    }

    /** «Atendida»: la llamada desaparece para todos los meseros del restaurante. */
    @DeleteMapping("/{tableId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAnyRole('ADMIN','WAITER')")
    public void acknowledge(@PathVariable UUID tableId) {
        registry.acknowledge(TenantContext.require(), tableId);
    }
}
