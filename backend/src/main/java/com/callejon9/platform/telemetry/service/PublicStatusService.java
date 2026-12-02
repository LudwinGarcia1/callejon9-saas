package com.callejon9.platform.telemetry.service;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

/**
 * Estado publico de la plataforma para la pagina /status.
 *
 * <p>Solo publica agregados que no revelan nada de ningun restaurante ni el
 * volumen del negocio: si la API y la base responden ahora, y por dia de los
 * ultimos 90 el porcentaje de peticiones sin error 5xx y la latencia p95 de la
 * API en produccion. No incluye conteos, rutas ni mensajes de error.
 *
 * <p>El historial sale de Sentry y se guarda 5 minutos: la pagina es publica y
 * no debe convertir cada visita en consultas a Sentry. Sin token de Sentry, la
 * pagina muestra solo el estado actual.
 */
@Service
public class PublicStatusService {

    private static final Logger log = LoggerFactory.getLogger(PublicStatusService.class);

    static final int HISTORY_DAYS = 90;
    static final double SLO_PERCENT = 99.5;
    private static final Duration HISTORY_TTL = Duration.ofMinutes(5);

    public enum Status { OPERATIONAL, DEGRADED, OUTAGE }

    public record Component(String name, Status status, String detail) {
    }

    /** {@code availability} y {@code p95Ms} son null en un dia sin trafico. */
    public record Day(LocalDate date, Double availability, Double p95Ms) {
    }

    public record History(boolean available, double sloPercent, Double availability90d,
                          Double availabilityLast24h, List<Day> days) {
    }

    public record PublicStatus(Status overall, Instant checkedAt, List<Component> components, History history) {
    }

    private record CachedHistory(Instant expiresAt, History history) {
    }

    private final SentryApiClient sentry;
    private final SentryTelemetryProperties properties;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final AtomicReference<CachedHistory> cache = new AtomicReference<>();

    @Autowired
    public PublicStatusService(SentryApiClient sentry, SentryTelemetryProperties properties,
                               JdbcTemplate jdbcTemplate) {
        this(sentry, properties, jdbcTemplate, Clock.systemUTC());
    }

    PublicStatusService(SentryApiClient sentry, SentryTelemetryProperties properties,
                        JdbcTemplate jdbcTemplate, Clock clock) {
        this.sentry = sentry;
        this.properties = properties;
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    public PublicStatus status() {
        Instant now = clock.instant();
        boolean databaseUp = databaseResponds();
        History history = history(now);

        List<Component> components = List.of(
                new Component("API", Status.OPERATIONAL, "Responde peticiones"),
                new Component("Base de datos", databaseUp ? Status.OPERATIONAL : Status.OUTAGE,
                        databaseUp ? "Responde consultas" : "No responde"),
                new Component("Menú QR y pedidos", databaseUp ? Status.OPERATIONAL : Status.OUTAGE,
                        databaseUp ? "Los comensales pueden pedir" : "Los pedidos no se pueden registrar"));

        Status overall;
        if (!databaseUp) {
            overall = Status.OUTAGE;
        } else if (history.availabilityLast24h() != null && history.availabilityLast24h() < SLO_PERCENT) {
            overall = Status.DEGRADED;
        } else {
            overall = Status.OPERATIONAL;
        }
        return new PublicStatus(overall, now, components, history);
    }

    private boolean databaseResponds() {
        try {
            Integer one = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return Integer.valueOf(1).equals(one);
        } catch (RuntimeException exception) {
            log.warn("La base de datos no respondio al chequeo de estado: {}", exception.getClass().getSimpleName());
            return false;
        }
    }

    private History history(Instant now) {
        CachedHistory cached = cache.get();
        if (cached != null && cached.expiresAt().isAfter(now)) {
            return cached.history();
        }
        History fresh = loadHistory();
        cache.set(new CachedHistory(now.plus(HISTORY_TTL), fresh));
        return fresh;
    }

    private History loadHistory() {
        if (!properties.configured()) {
            return new History(false, SLO_PERCENT, null, null, List.of());
        }
        try {
            JsonNode byStatus = sentry.get("events-stats/", params()
                    .with("yAxis", "count()")
                    .with("field", "span.status")
                    .with("field", "count()")
                    .with("topEvents", "10")
                    .with("orderby", "-count()")
                    .build());
            JsonNode latency = sentry.get("events-stats/", params()
                    .with("yAxis", "p95(span.duration)")
                    .build());
            return toHistory(byStatus, latency);
        } catch (TelemetryUnavailableException exception) {
            // La pagina publica no falla por Sentry: muestra el estado actual sin historial.
            return new History(false, SLO_PERCENT, null, null, List.of());
        }
    }

    static History toHistory(JsonNode byStatus, JsonNode latency) {
        Map<String, TreeMap<Long, Double>> statusSeries = TelemetryService.seriesByKey(byStatus, "ok");
        TreeMap<Long, Double> p95 = TelemetryService.seriesByKey(latency, "p95").getOrDefault("p95", new TreeMap<>());

        TreeSet<Long> timestamps = new TreeSet<>(p95.keySet());
        statusSeries.values().forEach(points -> timestamps.addAll(points.keySet()));

        List<Day> days = new ArrayList<>();
        long totalAll = 0;
        long errorsAll = 0;
        long totalLast = 0;
        long errorsLast = 0;
        Long lastTimestamp = timestamps.isEmpty() ? null : timestamps.last();
        for (long timestamp : timestamps) {
            long total = 0;
            long errors = 0;
            for (var entry : statusSeries.entrySet()) {
                Double value = entry.getValue().get(timestamp);
                long count = value == null ? 0 : Math.round(value);
                total += count;
                if (TelemetryService.SERVER_ERROR_STATUSES.contains(entry.getKey())) {
                    errors += count;
                }
            }
            totalAll += total;
            errorsAll += errors;
            if (lastTimestamp != null && timestamp == lastTimestamp) {
                totalLast = total;
                errorsLast = errors;
            }
            Double latencyMs = total == 0 ? null : p95.get(timestamp);
            days.add(new Day(LocalDate.ofInstant(Instant.ofEpochSecond(timestamp), ZoneOffset.UTC),
                    availability(total, errors), latencyMs));
        }
        return new History(true, SLO_PERCENT, availability(totalAll, errorsAll),
                availability(totalLast, errorsLast), days);
    }

    private static Double availability(long total, long errors) {
        return total == 0 ? null : 100.0 * (total - errors) / total;
    }

    private static Params params() {
        return new Params()
                .with("dataset", "spans")
                .with("query", "is_transaction:true project:" + TelemetryService.API_PROJECT)
                .with("environment", "production")
                .with("statsPeriod", HISTORY_DAYS + "d")
                .with("interval", "1d");
    }

    private static final class Params {
        private final MultiValueMap<String, String> values = new LinkedMultiValueMap<>();

        Params with(String name, String value) {
            values.add(name, value);
            return this;
        }

        MultiValueMap<String, String> build() {
            return values;
        }
    }
}
