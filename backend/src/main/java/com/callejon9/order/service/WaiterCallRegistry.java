package com.callejon9.order.service;

import com.callejon9.order.web.dto.WaiterCallReason;
import com.callejon9.order.web.dto.WaiterCallResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Llamadas al mesero que nadie ha atendido, por restaurante y mesa.
 *
 * <p>El aviso en tiempo real llega solo a las pantallas conectadas en ese
 * instante. Sin este registro, una llamada hecha mientras el panel del mesero
 * estaba cerrado, reconectando o sin conexion (el plan F1 del frontend admite
 * pocas conexiones a la vez) se perdia, aunque el comensal ya habia visto
 * «Mesero notificado». Las pantallas consultan este registro al abrir y cada
 * pocos segundos, y la llamada sigue visible hasta que alguien la atiende o
 * vence {@link #TTL}.
 *
 * <p>Vive en memoria de la instancia, igual que {@link WaiterCallThrottle}:
 * son avisos de minutos, no historial, y no justifican una tabla. El tenant
 * de cada consulta sale de la sesion firmada ({@code TenantContext}), nunca
 * del cliente. Una llamada por mesa: si la mesa vuelve a llamar, se actualiza
 * la hora. Una cuenta pedida no baja a simple llamada: si la mesa toca la
 * campana despues de pedir la cuenta, sigue pendiente como cuenta.
 */
@Component
public class WaiterCallRegistry {

    /** Tiempo tras el cual una llamada sin atender deja de mostrarse. */
    public static final Duration TTL = Duration.ofMinutes(15);

    private final Map<UUID, Map<UUID, WaiterCallResponse>> callsByTenant = new ConcurrentHashMap<>();

    /**
     * Registra la llamada de una mesa, o actualiza su hora si ya estaba
     * pendiente, y devuelve la que queda: la que se debe avisar.
     */
    public WaiterCallResponse register(UUID tenantId, WaiterCallResponse call) {
        return callsByTenant.computeIfAbsent(tenantId, id -> new ConcurrentHashMap<>())
                .merge(call.tableId(), call, (pending, incoming) -> keepsBill(pending, incoming)
                        ? new WaiterCallResponse(incoming.tableId(), incoming.tableNumber(),
                                incoming.calledAt(), WaiterCallReason.BILL)
                        : incoming);
    }

    /** Llamadas vigentes del restaurante, la mas reciente primero. */
    public List<WaiterCallResponse> pending(UUID tenantId, Instant now) {
        Map<UUID, WaiterCallResponse> calls = callsByTenant.get(tenantId);
        if (calls == null) {
            return List.of();
        }
        calls.values().removeIf(call -> isExpired(call, now));
        return calls.values().stream()
                .sorted(Comparator.comparing(WaiterCallResponse::calledAt).reversed())
                .toList();
    }

    /** Marca como atendida la llamada de una mesa. No falla si ya no estaba. */
    public void acknowledge(UUID tenantId, UUID tableId) {
        Map<UUID, WaiterCallResponse> calls = callsByTenant.get(tenantId);
        if (calls != null) {
            calls.remove(tableId);
        }
    }

    private static boolean keepsBill(WaiterCallResponse pending, WaiterCallResponse incoming) {
        return pending.reason() == WaiterCallReason.BILL
                && incoming.reason() != WaiterCallReason.BILL
                && !isExpired(pending, incoming.calledAt());
    }

    private static boolean isExpired(WaiterCallResponse call, Instant now) {
        return !now.isBefore(call.calledAt().plus(TTL));
    }
}
