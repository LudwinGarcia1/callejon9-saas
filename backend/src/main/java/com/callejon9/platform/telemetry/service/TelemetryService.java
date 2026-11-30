package com.callejon9.platform.telemetry.service;

import com.callejon9.platform.telemetry.service.TelemetryReport.EndpointRow;
import com.callejon9.platform.telemetry.service.TelemetryReport.IssueRow;
import com.callejon9.platform.telemetry.service.TelemetryReport.LogMessageRow;
import com.callejon9.platform.telemetry.service.TelemetryReport.LogPoint;
import com.callejon9.platform.telemetry.service.TelemetryReport.Logs;
import com.callejon9.platform.telemetry.service.TelemetryReport.MetricPoint;
import com.callejon9.platform.telemetry.service.TelemetryReport.Metrics;
import com.callejon9.platform.telemetry.service.TelemetryReport.Slo;
import com.callejon9.platform.telemetry.service.TelemetryReport.Summary;
import com.callejon9.platform.telemetry.service.TelemetryReport.TrafficPoint;
import com.callejon9.platform.telemetry.service.TelemetryReport.Traces;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

/**
 * Arma el reporte de telemetria del panel de plataforma a partir de Sentry.
 *
 * <p>Hace siete consultas de solo lectura en paralelo y guarda el resultado
 * unos segundos por periodo y entorno, para que varias pestanas abiertas no
 * agoten el limite de la API de Sentry.
 *
 * <p>Las metricas de negocio no traen restaurante ni montos (ver
 * BusinessMetrics): este reporte es de toda la plataforma y por eso solo lo ve
 * SUPER_ADMIN.
 */
@Service
public class TelemetryService {

    static final long CRITICAL_LATENCY_P95_MS = 800;
    static final double SUCCESS_RATE_PERCENT = 99.5;

    static final List<String> BUSINESS_METRICS = List.of(
            "orders_opened", "orders_sent_to_kitchen", "checkouts_completed",
            "login_failures", "session_refresh_failures",
            "offline_orders_queued", "offline_orders_sent", "orders_rejected");

    private static final List<String> TREND_METRICS =
            List.of("orders_opened", "checkouts_completed", "login_failures");

    static final String API_PROJECT = "restohub-server";

    /** Estados de span que Sentry asigna a respuestas 5xx. */
    static final Set<String> SERVER_ERROR_STATUSES = Set.of(
            "internal_error", "unavailable", "unimplemented", "deadline_exceeded",
            "data_loss", "unknown_error");

    /** Estados de span que corresponden a respuestas 4xx: rechazos esperados, no fallas. */
    static final Set<String> CLIENT_REJECTION_STATUSES = Set.of(
            "invalid_argument", "unauthenticated", "permission_denied", "not_found",
            "already_exists", "failed_precondition", "resource_exhausted", "aborted",
            "out_of_range", "cancelled");

    /** Rutas criticas del SLA: inicio de sesion, ordenes, cocina, cobro y menu QR. */
    private static final Set<String> CRITICAL_ROUTES = Set.of(
            "POST /api/v1/auth/login",
            "POST /api/v1/orders",
            "POST /api/v1/orders/{id}/items",
            "POST /api/v1/orders/{id}/send-to-kitchen",
            "POST /api/v1/orders/{id}/checkout",
            "POST /api/v1/kitchen/items/{itemId}/status",
            "GET /api/v1/public/{slug}/catalog",
            "POST /api/v1/public/{slug}/tables/{tableNumber}/orders");

    private static final Map<String, String> COMPONENT_BY_PROJECT = Map.of(
            API_PROJECT, "API",
            "restohub-frontend", "Web",
            "restohub-meseros", "App meseros",
            "restohub-clientes", "App clientes");

    private static final int MAX_ENDPOINTS = 15;
    private static final int MAX_LOG_MESSAGES = 8;
    private static final int MAX_ISSUES_LISTED = 6;
    private static final int ISSUES_FETCH_LIMIT = 25;
    private static final int MAX_MESSAGE_LENGTH = 500;

    private final SentryApiClient sentry;
    private final SentryTelemetryProperties properties;
    private final Clock clock;
    private final ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor();
    private final Map<String, CachedReport> cache = new ConcurrentHashMap<>();

    @Autowired
    public TelemetryService(SentryApiClient sentry, SentryTelemetryProperties properties) {
        this(sentry, properties, Clock.systemUTC());
    }

    TelemetryService(SentryApiClient sentry, SentryTelemetryProperties properties, Clock clock) {
        this.sentry = sentry;
        this.properties = properties;
        this.clock = clock;
    }

    private record CachedReport(Instant expiresAt, TelemetryReport report) {
    }

    public TelemetryReport report(TelemetryPeriod period, TelemetryEnvironment environment) {
        if (!properties.configured()) {
            throw new TelemetryNotConfiguredException();
        }
        String key = period.code() + "|" + environment.code();
        Instant now = clock.instant();
        CachedReport cached = cache.get(key);
        if (cached != null && cached.expiresAt().isAfter(now)) {
            return cached.report();
        }
        TelemetryReport report = build(period, environment, now);
        cache.put(key, new CachedReport(now.plus(properties.cacheTtl()), report));
        return report;
    }

    private TelemetryReport build(TelemetryPeriod period, TelemetryEnvironment environment, Instant now) {
        CompletableFuture<JsonNode> metricTotals = async(() -> sentry.get("events/",
                params(period, environment, "tracemetrics", metricFilter(BUSINESS_METRICS))
                        .with("field", "metric.name")
                        .with("field", "sum(value)")
                        .with("per_page", "50")
                        .build()));
        CompletableFuture<JsonNode> metricTrend = async(() -> sentry.get("events-stats/",
                params(period, environment, "tracemetrics", metricFilter(TREND_METRICS))
                        .with("yAxis", "sum(value)")
                        .with("field", "metric.name")
                        .with("field", "sum(value)")
                        .with("topEvents", String.valueOf(TREND_METRICS.size()))
                        .with("orderby", "-sum(value)")
                        .with("interval", period.interval())
                        .build()));
        CompletableFuture<JsonNode> endpoints = async(() -> sentry.get("events/",
                params(period, environment, "spans", "is_transaction:true")
                        .with("field", "project")
                        .with("field", "transaction")
                        .with("field", "count()")
                        .with("field", "p95(span.duration)")
                        .with("sort", "-count()")
                        .with("per_page", String.valueOf(MAX_ENDPOINTS))
                        .build()));
        CompletableFuture<JsonNode> apiStatuses = async(() -> sentry.get("events/",
                params(period, environment, "spans", "is_transaction:true project:" + API_PROJECT)
                        .with("field", "span.status")
                        .with("field", "count()")
                        .with("per_page", "50")
                        .build()));
        CompletableFuture<JsonNode> apiTraffic = async(() -> sentry.get("events-stats/",
                params(period, environment, "spans", "is_transaction:true project:" + API_PROJECT)
                        .with("yAxis", "count()")
                        .with("yAxis", "p95(span.duration)")
                        .with("interval", period.interval())
                        .build()));
        CompletableFuture<JsonNode> logVolume = async(() -> sentry.get("events-stats/",
                params(period, environment, "ourlogs", "")
                        .with("yAxis", "count()")
                        .with("field", "severity")
                        .with("field", "count()")
                        .with("topEvents", "5")
                        .with("orderby", "-count()")
                        .with("interval", period.interval())
                        .build()));
        CompletableFuture<JsonNode> logMessages = async(() -> sentry.get("events/",
                params(period, environment, "ourlogs", "severity:[warn,warning,error,fatal]")
                        .with("field", "project")
                        .with("field", "severity")
                        .with("field", "message")
                        .with("field", "count()")
                        .with("sort", "-count()")
                        .with("per_page", String.valueOf(MAX_LOG_MESSAGES))
                        .build()));
        CompletableFuture<JsonNode> issues = async(() -> sentry.get("issues/",
                issueParams(period, environment)));

        Map<String, Long> totals = metricTotals(join(metricTotals));
        List<MetricPoint> metricSeries = metricSeries(join(metricTrend));
        List<EndpointRow> endpointRows = endpointRows(join(endpoints));
        Map<String, Long> statusCounts = countsBy(join(apiStatuses), "span.status");
        List<TrafficPoint> traffic = trafficSeries(join(apiTraffic));
        List<LogPoint> logSeries = logSeries(join(logVolume));
        List<LogMessageRow> topMessages = logMessages(join(logMessages));
        List<IssueRow> allIssues = issueRows(join(issues));

        Summary summary = summary(totals, endpointRows, statusCounts, allIssues);
        return new TelemetryReport(
                period.code(),
                environment.code(),
                now,
                properties.webUrl(),
                new Slo(CRITICAL_LATENCY_P95_MS, SUCCESS_RATE_PERCENT),
                summary,
                new Metrics(totals, metricSeries),
                new Traces(endpointRows, traffic),
                new Logs(logSeries, topMessages),
                allIssues.stream().limit(MAX_ISSUES_LISTED).toList());
    }

    // --- Resumen para decidir ---------------------------------------------

    static Summary summary(Map<String, Long> totals, List<EndpointRow> endpoints,
                           Map<String, Long> statusCounts, List<IssueRow> issues) {
        long requests = statusCounts.values().stream().mapToLong(Long::longValue).sum();
        long serverErrors = sumOf(statusCounts, SERVER_ERROR_STATUSES);
        long clientRejections = sumOf(statusCounts, CLIENT_REJECTION_STATUSES);
        Double successRate = requests == 0 ? null : 100.0 * (requests - serverErrors) / requests;

        EndpointRow worstCritical = endpoints.stream()
                .filter(EndpointRow::critical)
                .max((left, right) -> Double.compare(left.p95Ms(), right.p95Ms()))
                .orElse(null);

        long opened = totals.getOrDefault("orders_opened", 0L);
        long checkouts = totals.getOrDefault("checkouts_completed", 0L);
        Double conversion = opened == 0 ? null : 100.0 * checkouts / opened;

        return new Summary(
                successRate,
                requests,
                serverErrors,
                clientRejections,
                worstCritical == null ? null : worstCritical.p95Ms(),
                worstCritical == null ? null : worstCritical.name(),
                conversion,
                issues.size(),
                issues.size() >= ISSUES_FETCH_LIMIT);
    }

    private static long sumOf(Map<String, Long> counts, Set<String> keys) {
        return counts.entrySet().stream()
                .filter(entry -> keys.contains(entry.getKey()))
                .mapToLong(Map.Entry::getValue)
                .sum();
    }

    // --- Metricas ---------------------------------------------------------

    static Map<String, Long> metricTotals(JsonNode response) {
        Map<String, Long> totals = new LinkedHashMap<>();
        BUSINESS_METRICS.forEach(name -> totals.put(name, 0L));
        for (JsonNode row : rows(response)) {
            String name = row.path("metric.name").asText();
            if (totals.containsKey(name)) {
                totals.put(name, Math.round(row.path("sum(value)").asDouble(0)));
            }
        }
        return totals;
    }

    static List<MetricPoint> metricSeries(JsonNode response) {
        Map<String, TreeMap<Long, Double>> series = seriesByKey(response, TREND_METRICS.get(0));
        List<MetricPoint> points = new ArrayList<>();
        for (long timestamp : timestamps(series)) {
            points.add(new MetricPoint(timestamp,
                    valueAt(series, "orders_opened", timestamp),
                    valueAt(series, "checkouts_completed", timestamp),
                    valueAt(series, "login_failures", timestamp)));
        }
        return points;
    }

    // --- Trazas -----------------------------------------------------------

    static List<EndpointRow> endpointRows(JsonNode response) {
        List<EndpointRow> endpoints = new ArrayList<>();
        for (JsonNode row : rows(response)) {
            String project = row.path("project").asText();
            String name = row.path("transaction").asText();
            endpoints.add(new EndpointRow(
                    component(project),
                    name,
                    row.path("count()").asLong(0),
                    row.path("p95(span.duration)").asDouble(0),
                    API_PROJECT.equals(project) && CRITICAL_ROUTES.contains(name)));
        }
        return endpoints;
    }

    static List<TrafficPoint> trafficSeries(JsonNode response) {
        Map<String, TreeMap<Long, Double>> series = seriesByKey(response, "count()");
        List<TrafficPoint> points = new ArrayList<>();
        for (long timestamp : timestamps(series)) {
            long requests = valueAt(series, "count()", timestamp);
            Double p95 = series.getOrDefault("p95(span.duration)", new TreeMap<>()).get(timestamp);
            points.add(new TrafficPoint(timestamp, requests, requests == 0 ? null : p95));
        }
        return points;
    }

    // --- Logs -------------------------------------------------------------

    static List<LogPoint> logSeries(JsonNode response) {
        Map<String, TreeMap<Long, Double>> series = seriesByKey(response, "info");
        List<LogPoint> points = new ArrayList<>();
        for (long timestamp : timestamps(series)) {
            long info = valueAt(series, "info", timestamp) + valueAt(series, "debug", timestamp)
                    + valueAt(series, "trace", timestamp);
            long warn = valueAt(series, "warn", timestamp) + valueAt(series, "warning", timestamp);
            long error = valueAt(series, "error", timestamp) + valueAt(series, "fatal", timestamp);
            points.add(new LogPoint(timestamp, info, warn, error));
        }
        return points;
    }

    static List<LogMessageRow> logMessages(JsonNode response) {
        List<LogMessageRow> messages = new ArrayList<>();
        for (JsonNode row : rows(response)) {
            String message = row.path("message").asText("");
            if (message.length() > MAX_MESSAGE_LENGTH) {
                message = message.substring(0, MAX_MESSAGE_LENGTH - 1) + "…";
            }
            messages.add(new LogMessageRow(
                    component(row.path("project").asText()),
                    row.path("severity").asText(),
                    message,
                    row.path("count()").asLong(0)));
        }
        return messages;
    }

    // --- Issues -----------------------------------------------------------

    static List<IssueRow> issueRows(JsonNode response) {
        List<IssueRow> issues = new ArrayList<>();
        if (response == null || !response.isArray()) {
            return issues;
        }
        for (JsonNode issue : response) {
            issues.add(new IssueRow(
                    issue.path("shortId").asText(),
                    issue.path("title").asText(),
                    component(issue.path("project").path("slug").asText()),
                    issue.path("level").asText(),
                    issue.path("count").asLong(0),
                    parseInstant(issue.path("lastSeen").asText(null)),
                    issue.path("permalink").asText(null)));
        }
        return issues;
    }

    // --- Utilidades de parseo ---------------------------------------------

    static String component(String project) {
        return COMPONENT_BY_PROJECT.getOrDefault(project, project);
    }

    private static Iterable<JsonNode> rows(JsonNode response) {
        JsonNode data = response == null ? null : response.get("data");
        return data != null && data.isArray() ? data : List.of();
    }

    private static Map<String, Long> countsBy(JsonNode response, String field) {
        Map<String, Long> counts = new LinkedHashMap<>();
        for (JsonNode row : rows(response)) {
            counts.merge(row.path(field).asText(), row.path("count()").asLong(0), Long::sum);
        }
        return counts;
    }

    /**
     * events-stats responde con una sola serie ({@code {"data": [...]}}) o con
     * varias indexadas por grupo o eje ({@code {"info": {"data": [...]}}}).
     * Cada punto es {@code [timestamp, [{"count": valor}]]}.
     */
    static Map<String, TreeMap<Long, Double>> seriesByKey(JsonNode response, String singleKey) {
        Map<String, TreeMap<Long, Double>> series = new LinkedHashMap<>();
        if (response == null || response.isNull()) {
            return series;
        }
        if (response.path("data").isArray()) {
            series.put(singleKey, points(response.get("data")));
            return series;
        }
        response.fields().forEachRemaining(entry -> {
            JsonNode data = entry.getValue().path("data");
            if (data.isArray()) {
                series.put(entry.getKey(), points(data));
            }
        });
        return series;
    }

    private static TreeMap<Long, Double> points(JsonNode data) {
        TreeMap<Long, Double> points = new TreeMap<>();
        for (JsonNode point : data) {
            long timestamp = point.path(0).asLong();
            JsonNode value = point.path(1).path(0).path("count");
            points.put(timestamp, value.isNumber() ? value.asDouble() : null);
        }
        return points;
    }

    private static Set<Long> timestamps(Map<String, TreeMap<Long, Double>> series) {
        Set<Long> timestamps = new TreeSet<>();
        series.values().forEach(points -> timestamps.addAll(points.keySet()));
        return timestamps;
    }

    private static long valueAt(Map<String, TreeMap<Long, Double>> series, String key, long timestamp) {
        TreeMap<Long, Double> points = series.get(key);
        Double value = points == null ? null : points.get(timestamp);
        return value == null ? 0 : Math.round(value);
    }

    private static Instant parseInstant(String value) {
        if (value == null) {
            return null;
        }
        try {
            return Instant.parse(value);
        } catch (DateTimeParseException exception) {
            return null;
        }
    }

    private static String metricFilter(List<String> names) {
        return "metric.name:[" + String.join(",", names) + "]";
    }

    // --- Consultas --------------------------------------------------------

    private static QueryParams params(TelemetryPeriod period, TelemetryEnvironment environment,
                                      String dataset, String query) {
        QueryParams params = new QueryParams()
                .with("dataset", dataset)
                .with("statsPeriod", period.code());
        if (!query.isBlank()) {
            params.with("query", query);
        }
        if (environment.sentryName() != null) {
            params.with("environment", environment.sentryName());
        }
        return params;
    }

    private static MultiValueMap<String, String> issueParams(TelemetryPeriod period,
                                                             TelemetryEnvironment environment) {
        QueryParams params = new QueryParams()
                .with("query", "is:unresolved")
                .with("statsPeriod", period.code())
                .with("sort", "freq")
                .with("limit", String.valueOf(ISSUES_FETCH_LIMIT));
        if (environment.sentryName() != null) {
            params.with("environment", environment.sentryName());
        }
        return params.build();
    }

    private static final class QueryParams {
        private final MultiValueMap<String, String> values = new LinkedMultiValueMap<>();

        QueryParams with(String name, String value) {
            values.add(name, value);
            return this;
        }

        MultiValueMap<String, String> build() {
            return values;
        }
    }

    private <T> CompletableFuture<T> async(Supplier<T> supplier) {
        return CompletableFuture.supplyAsync(supplier, executor);
    }

    private static <T> T join(CompletableFuture<T> future) {
        try {
            return future.join();
        } catch (CompletionException exception) {
            if (exception.getCause() instanceof RuntimeException cause) {
                throw cause;
            }
            throw exception;
        }
    }
}
