package com.callejon9.order.service;

import com.callejon9.order.web.dto.WaiterCallReason;
import com.callejon9.order.web.dto.WaiterCallResponse;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("Registro de llamadas al mesero pendientes")
class WaiterCallRegistryTest {

    private final WaiterCallRegistry registry = new WaiterCallRegistry();
    private final UUID tenantA = UUID.randomUUID();
    private final UUID tenantB = UUID.randomUUID();
    private final Instant start = Instant.parse("2026-11-29T18:00:00Z");

    @Test
    @DisplayName("lista las llamadas del restaurante, la mas reciente primero, y una sola por mesa")
    void listsPendingCallsNewestFirst() {
        UUID mesa3 = UUID.randomUUID();
        UUID mesa7 = UUID.randomUUID();
        registry.register(tenantA, call(mesa3, 3, start));
        registry.register(tenantA, call(mesa7, 7, start.plusSeconds(10)));
        registry.register(tenantA, call(mesa3, 3, start.plusSeconds(20)));

        assertThat(registry.pending(tenantA, start.plusSeconds(30)))
                .extracting(WaiterCallResponse::tableNumber, WaiterCallResponse::calledAt)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(3, start.plusSeconds(20)),
                        org.assertj.core.groups.Tuple.tuple(7, start.plusSeconds(10)));
    }

    @Test
    @DisplayName("un restaurante no ve las llamadas de otro")
    void tenantsAreIsolated() {
        registry.register(tenantA, call(UUID.randomUUID(), 5, start));

        assertThat(registry.pending(tenantB, start)).isEmpty();
    }

    @Test
    @DisplayName("la llamada atendida desaparece y atender dos veces no falla")
    void acknowledgedCallDisappears() {
        UUID mesa5 = UUID.randomUUID();
        registry.register(tenantA, call(mesa5, 5, start));

        registry.acknowledge(tenantA, mesa5);
        registry.acknowledge(tenantA, mesa5);
        registry.acknowledge(tenantB, mesa5);

        assertThat(registry.pending(tenantA, start)).isEmpty();
    }

    @Test
    @DisplayName("atender en otro restaurante no borra la llamada")
    void acknowledgeIsScopedToTheTenant() {
        UUID mesa5 = UUID.randomUUID();
        registry.register(tenantA, call(mesa5, 5, start));

        registry.acknowledge(tenantB, mesa5);

        assertThat(registry.pending(tenantA, start)).hasSize(1);
    }

    @Test
    @DisplayName("la llamada sin atender vence despues del TTL")
    void callExpiresAfterTtl() {
        registry.register(tenantA, call(UUID.randomUUID(), 5, start));

        assertThat(registry.pending(tenantA, start.plus(WaiterCallRegistry.TTL).minusMillis(1))).hasSize(1);
        assertThat(registry.pending(tenantA, start.plus(WaiterCallRegistry.TTL))).isEmpty();
    }

    @Test
    @DisplayName("la cuenta pedida no baja a llamada si la mesa vuelve a tocar la campana")
    void billIsKeptWhenTheTableCallsAgain() {
        UUID mesa5 = UUID.randomUUID();
        registry.register(tenantA, call(mesa5, 5, start, WaiterCallReason.BILL));

        WaiterCallResponse kept = registry.register(tenantA, call(mesa5, 5, start.plusSeconds(30)));

        assertThat(kept.reason()).isEqualTo(WaiterCallReason.BILL);
        assertThat(kept.calledAt()).isEqualTo(start.plusSeconds(30));
        assertThat(registry.pending(tenantA, start.plusSeconds(31)))
                .extracting(WaiterCallResponse::reason)
                .containsExactly(WaiterCallReason.BILL);
    }

    @Test
    @DisplayName("pedir la cuenta despues de llamar al mesero cambia el motivo a cuenta")
    void billReplacesAPendingCall() {
        UUID mesa5 = UUID.randomUUID();
        registry.register(tenantA, call(mesa5, 5, start));

        WaiterCallResponse updated = registry.register(tenantA, call(mesa5, 5, start.plusSeconds(5), WaiterCallReason.BILL));

        assertThat(updated.reason()).isEqualTo(WaiterCallReason.BILL);
        assertThat(registry.pending(tenantA, start.plusSeconds(6))).containsExactly(updated);
    }

    @Test
    @DisplayName("una cuenta vencida no se hereda: la llamada nueva es solo llamada")
    void expiredBillIsNotInherited() {
        UUID mesa5 = UUID.randomUUID();
        registry.register(tenantA, call(mesa5, 5, start, WaiterCallReason.BILL));

        WaiterCallResponse fresh = registry.register(tenantA, call(mesa5, 5, start.plus(WaiterCallRegistry.TTL)));

        assertThat(fresh.reason()).isEqualTo(WaiterCallReason.WAITER);
    }

    private static WaiterCallResponse call(UUID tableId, int tableNumber, Instant calledAt) {
        return call(tableId, tableNumber, calledAt, WaiterCallReason.WAITER);
    }

    private static WaiterCallResponse call(UUID tableId, int tableNumber, Instant calledAt, WaiterCallReason reason) {
        return new WaiterCallResponse(tableId, tableNumber, calledAt, reason);
    }
}
