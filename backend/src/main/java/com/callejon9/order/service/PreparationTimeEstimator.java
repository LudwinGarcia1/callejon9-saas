package com.callejon9.order.service;

import com.callejon9.order.domain.KitchenItemStatus;
import com.callejon9.order.domain.Order;
import com.callejon9.order.domain.OrderItem;
import com.callejon9.order.repository.OrderItemRepository;
import com.callejon9.shared.time.BusinessCalendar;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Estima cuando estara listo un pedido con el historial real de la cocina.
 * Es el "tiempo estimado" que ve el comensal: un modelo estadistico que corre
 * en nuestro servidor, sobre los datos del propio restaurante (RLS), sin
 * enviar nada a servicios externos.
 *
 * <p>Tres senales:
 * <ol>
 *   <li><b>Cada platillo:</b> el percentil 75 de cuanto tardo en los ultimos
 *       30 dias. Se usa p75 y no el promedio para no prometer de menos: tres
 *       de cada cuatro veces estuvo listo antes.</li>
 *   <li><b>La hora:</b> si a esta hora la cocina suele ir mas lenta o mas
 *       rapida que en el resto del dia, se ajusta (entre 0.7x y 1.6x).</li>
 *   <li><b>La carga:</b> los platillos que la cocina tiene por delante entre
 *       el ritmo real con que los saco en la ultima hora.</li>
 * </ol>
 * Sin historial suficiente para un platillo se usa el de toda la cocina, y si
 * tampoco hay, un valor conservador; en ambos casos se marca como aproximado.
 *
 * <p>Debe llamarse dentro de una transaccion con el tenant del restaurante.
 */
@Service
public class PreparationTimeEstimator {

    static final Duration HISTORY = Duration.ofDays(30);
    static final Duration DEFAULT_PREPARATION = Duration.ofMinutes(12);
    static final int MIN_SAMPLES = 5;
    static final int MIN_BAND_SAMPLES = 20;
    static final double MIN_HOUR_FACTOR = 0.7;
    static final double MAX_HOUR_FACTOR = 1.6;

    public record Estimate(
            /** Momento estimado en que todo el pedido estara listo; null si ya lo esta. */
            Instant readyAt,
            /** Platillos del historial que respaldan la estimacion. */
            long samples,
            /** Verdadero si algun platillo no tenia historial propio suficiente. */
            boolean approximate) {
    }

    private final OrderItemRepository orderItemRepository;
    private final BusinessCalendar businessCalendar;

    public PreparationTimeEstimator(OrderItemRepository orderItemRepository, BusinessCalendar businessCalendar) {
        this.orderItemRepository = orderItemRepository;
        this.businessCalendar = businessCalendar;
    }

    public Estimate estimate(Order order, List<OrderItem> items, Instant now) {
        List<OrderItem> pending = items.stream()
                .filter(item -> item.getKitchenStatus() == KitchenItemStatus.PENDING
                        || item.getKitchenStatus() == KitchenItemStatus.IN_PREPARATION)
                .toList();
        if (pending.isEmpty()) {
            return new Estimate(null, 0, false);
        }

        Instant since = now.minus(HISTORY);
        List<UUID> productIds = pending.stream().map(OrderItem::getProductId)
                .filter(Objects::nonNull).distinct().toList();
        Map<UUID, ProductHistory> history = productIds.isEmpty() ? Map.of()
                : productHistory(orderItemRepository.preparationHistory(since, productIds));

        ZoneId zone = businessCalendar.current().zone();
        int hour = now.atZone(zone).getHour();
        KitchenBands bands = kitchenBands(
                orderItemRepository.kitchenPreparationByHourBand(since, zone.getId(), hour));

        Duration slowest = Duration.ZERO;
        long samples = 0;
        boolean approximate = false;
        for (OrderItem item : pending) {
            ProductHistory own = item.getProductId() == null ? null : history.get(item.getProductId());
            Duration preparation;
            if (own != null && own.samples() >= MIN_SAMPLES) {
                preparation = own.p75();
                samples += own.samples();
            } else if (bands.overall() != null) {
                preparation = bands.overall();
                approximate = true;
            } else {
                preparation = DEFAULT_PREPARATION;
                approximate = true;
            }
            if (preparation.compareTo(slowest) > 0) {
                slowest = preparation;
            }
        }

        Duration adjusted = Duration.ofSeconds(Math.round(slowest.toSeconds() * bands.hourFactor()));
        Instant start = order.getSentToKitchenAt() != null ? order.getSentToKitchenAt() : order.getOpenedAt();
        Instant byHistory = start.plus(adjusted);

        Instant byQueue = now;
        long ahead = orderItemRepository.countKitchenQueueAhead(start);
        long doneLastHour = orderItemRepository.countByReadyAtAfter(now.minus(Duration.ofHours(1)));
        if (ahead > 0 && doneLastHour > 0) {
            double minutesPerItem = 60.0 / doneLastHour;
            byQueue = now.plusSeconds(Math.round(ahead * minutesPerItem * 60));
        }

        // Nunca "listo hace 3 minutos" mientras siga en cocina: al menos un minuto mas.
        Instant floor = now.plus(Duration.ofMinutes(1));
        Instant readyAt = latest(byHistory, latest(byQueue, floor));
        return new Estimate(readyAt, samples, approximate);
    }

    // --- Apoyo -----------------------------------------------------------

    record ProductHistory(long samples, Duration p75) {
    }

    /** {@code overall}: p75 de toda la cocina (null sin historial); {@code hourFactor}: ajuste por franja. */
    record KitchenBands(Duration overall, double hourFactor) {
    }

    static Map<UUID, ProductHistory> productHistory(List<Object[]> rows) {
        Map<UUID, ProductHistory> history = new HashMap<>();
        for (Object[] row : rows) {
            history.put((UUID) row[0], new ProductHistory(
                    ((Number) row[1]).longValue(), seconds(row[2])));
        }
        return history;
    }

    static KitchenBands kitchenBands(List<Object[]> rows) {
        long inSamples = 0;
        long outSamples = 0;
        Duration in = null;
        Duration out = null;
        for (Object[] row : rows) {
            boolean inBand = Boolean.TRUE.equals(row[0]);
            long samples = ((Number) row[1]).longValue();
            Duration p75 = seconds(row[2]);
            if (inBand) {
                inSamples = samples;
                in = p75;
            } else {
                outSamples = samples;
                out = p75;
            }
        }
        long total = inSamples + outSamples;
        if (total < MIN_SAMPLES) {
            return new KitchenBands(null, 1.0);
        }
        // p75 global aproximado: el de la franja con mas muestras.
        Duration overall = inSamples >= outSamples ? in : out;
        double factor = 1.0;
        if (in != null && out != null && inSamples >= MIN_BAND_SAMPLES && outSamples >= MIN_BAND_SAMPLES
                && out.toSeconds() > 0) {
            factor = Math.max(MIN_HOUR_FACTOR,
                    Math.min(MAX_HOUR_FACTOR, (double) in.toSeconds() / out.toSeconds()));
        }
        return new KitchenBands(overall, factor);
    }

    private static Duration seconds(Object value) {
        return Duration.ofSeconds(Math.max(0, Math.round(((Number) value).doubleValue())));
    }

    private static Instant latest(Instant a, Instant b) {
        return a.isAfter(b) ? a : b;
    }
}
