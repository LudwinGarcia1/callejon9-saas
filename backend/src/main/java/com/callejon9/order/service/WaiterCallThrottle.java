package com.callejon9.order.service;

import com.callejon9.order.web.dto.WaiterCallReason;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Limita los avisos de «Llamar al mesero» y «Cuenta» a uno por mesa y motivo
 * cada {@link #WINDOW}. El endpoint es publico: sin este limite, tocar el boton
 * repetidas veces (o un script) llenaria de avisos la pantalla de cada
 * mesero del restaurante.
 *
 * <p>La ventana es corta a proposito: absorbe el doble toque y las rafagas,
 * pero una mesa que vuelve a llamar despues de que la atendieron debe avisar
 * al instante. Con 20 s, el mesero marcaba «Atendida», la mesa volvia a
 * llamar y el aviso no salia.
 *
 * <p>La llamada repetida dentro de la ventana no es un error para el
 * comensal: el personal ya recibio el aviso de esa mesa. El motivo cuenta
 * aparte: pedir la cuenta justo despues de llamar al mesero avisa al instante. El estado vive en
 * memoria de esta instancia; con varias instancias el limite es por
 * instancia, lo que sigue acotando el ruido.
 */
@Component
public class WaiterCallThrottle {

    public static final Duration WINDOW = Duration.ofSeconds(3);

    /** Por encima de este tamano se descartan las entradas vencidas. */
    private static final int PURGE_THRESHOLD = 10_000;

    private final Map<String, Instant> lastCallByTable = new ConcurrentHashMap<>();

    /**
     * Devuelve {@code true} si la llamada de esa mesa debe avisarse ahora, y
     * la registra; {@code false} si la mesa ya llamo por el mismo motivo
     * dentro de la ventana.
     */
    public boolean tryAcquire(UUID tenantId, int tableNumber, WaiterCallReason reason, Instant now) {
        if (lastCallByTable.size() > PURGE_THRESHOLD) {
            lastCallByTable.values().removeIf(last -> !now.isBefore(last.plus(WINDOW)));
        }
        String key = tenantId + ":" + tableNumber + ":" + reason;
        boolean[] acquired = {false};
        lastCallByTable.compute(key, (k, last) -> {
            if (last != null && now.isBefore(last.plus(WINDOW))) {
                return last;
            }
            acquired[0] = true;
            return now;
        });
        return acquired[0];
    }
}
