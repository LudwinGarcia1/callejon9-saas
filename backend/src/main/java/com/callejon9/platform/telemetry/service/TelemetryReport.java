package com.callejon9.platform.telemetry.service;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Lo que el panel de plataforma necesita para decidir, ya agregado: los tres
 * pilares de la telemetria (metricas, trazas y logs) mas los issues abiertos.
 *
 * <p>Los porcentajes van de 0 a 100. Un valor {@code null} significa "sin
 * trafico en el periodo", no cero: un 0 % de exito y la ausencia de peticiones
 * llevan a decisiones opuestas.
 */
public record TelemetryReport(
        String period,
        String environment,
        Instant generatedAt,
        String sentryUrl,
        Slo slo,
        Summary summary,
        Metrics metrics,
        Traces traces,
        Logs logs,
        List<IssueRow> issues) {

    /** Objetivos del SLA (docs/entregas/sla, seccion 04). */
    public record Slo(long criticalLatencyP95Ms, double successRatePercent) {
    }

    public record Summary(
            Double apiSuccessRate,
            long apiRequests,
            long apiServerErrors,
            long apiClientRejections,
            Double worstCriticalP95Ms,
            String worstCriticalRoute,
            Double checkoutConversion,
            long unresolvedIssues,
            boolean unresolvedIssuesCapped) {
    }

    /** Conteos de negocio por nombre de metrica, y su evolucion. */
    public record Metrics(Map<String, Long> totals, List<MetricPoint> series) {
    }

    public record MetricPoint(long timestamp, long ordersOpened, long checkoutsCompleted, long loginFailures) {
    }

    public record Traces(List<EndpointRow> endpoints, List<TrafficPoint> series) {
    }

    public record EndpointRow(String component, String name, long count, double p95Ms, boolean critical) {
    }

    /** Trafico de la API por intervalo; p95 es null si no hubo peticiones. */
    public record TrafficPoint(long timestamp, long requests, Double p95Ms) {
    }

    public record Logs(List<LogPoint> series, List<LogMessageRow> topMessages) {
    }

    /** {@code error} incluye los logs fatal. */
    public record LogPoint(long timestamp, long info, long warn, long error) {
    }

    public record LogMessageRow(String component, String severity, String message, long count) {
    }

    public record IssueRow(String shortId, String title, String component, String level,
                           long count, Instant lastSeen, String url) {
    }
}
