package com.callejon9.platform.telemetry.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

/**
 * Reporte de telemetria a partir de respuestas de Sentry con la forma real de
 * su API (events, events-stats e issues), sin red.
 */
@DisplayName("Telemetria de plataforma")
class TelemetryServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Instant NOW = Instant.parse("2026-11-27T20:00:00Z");

    private FakeSentry sentry;
    private TelemetryService service;

    @BeforeEach
    void setUp() {
        sentry = new FakeSentry();
        service = new TelemetryService(sentry, properties("token-de-prueba"),
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    @DisplayName("la tasa de exito del SLA cuenta solo los 5xx, no los 401")
    void successRateCountsOnlyServerErrors() {
        TelemetryReport report = service.report(TelemetryPeriod.LAST_24_HOURS, TelemetryEnvironment.ALL);

        // 130 ok + 29 unauthenticated + 1 not_found + 1 internal_error = 161
        assertThat(report.summary().apiRequests()).isEqualTo(161);
        assertThat(report.summary().apiServerErrors()).isEqualTo(1);
        assertThat(report.summary().apiClientRejections()).isEqualTo(30);
        assertThat(report.summary().apiSuccessRate()).isCloseTo(100.0 * 160 / 161,
                org.assertj.core.data.Offset.offset(0.0001));
    }

    @Test
    @DisplayName("marca las rutas criticas de la API y elige la de peor p95")
    void picksWorstCriticalRoute() {
        TelemetryReport report = service.report(TelemetryPeriod.LAST_24_HOURS, TelemetryEnvironment.ALL);

        assertThat(report.traces().endpoints())
                .extracting(TelemetryReport.EndpointRow::name, TelemetryReport.EndpointRow::critical)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("POST /api/v1/orders", true),
                        org.assertj.core.groups.Tuple.tuple("POST /api/v1/orders/{id}/checkout", true),
                        org.assertj.core.groups.Tuple.tuple("/login", false));
        assertThat(report.traces().endpoints().get(2).component()).isEqualTo("Web");
        assertThat(report.summary().worstCriticalRoute()).isEqualTo("POST /api/v1/orders/{id}/checkout");
        assertThat(report.summary().worstCriticalP95Ms()).isEqualTo(940.5);
    }

    @Test
    @DisplayName("convierte las metricas de negocio en totales, embudo y tendencia")
    void businessMetrics() {
        TelemetryReport report = service.report(TelemetryPeriod.LAST_7_DAYS, TelemetryEnvironment.ALL);

        assertThat(report.metrics().totals())
                .containsEntry("orders_opened", 12L)
                .containsEntry("checkouts_completed", 5L)
                .containsEntry("offline_orders_queued", 0L);
        assertThat(report.summary().checkoutConversion()).isCloseTo(100.0 * 5 / 12,
                org.assertj.core.data.Offset.offset(0.0001));
        assertThat(report.metrics().series()).containsExactly(
                new TelemetryReport.MetricPoint(100, 0, 0, 0),
                new TelemetryReport.MetricPoint(200, 12, 5, 3));
    }

    @Test
    @DisplayName("agrupa los logs por severidad y separa trafico y p95 de la API")
    void logsAndTraffic() {
        TelemetryReport report = service.report(TelemetryPeriod.LAST_24_HOURS, TelemetryEnvironment.ALL);

        assertThat(report.logs().series()).containsExactly(
                new TelemetryReport.LogPoint(100, 51, 0, 0),
                new TelemetryReport.LogPoint(200, 5, 3, 1));
        assertThat(report.logs().topMessages()).singleElement()
                .satisfies(row -> {
                    assertThat(row.component()).isEqualTo("App clientes");
                    assertThat(row.count()).isEqualTo(3);
                });
        assertThat(report.traces().series()).containsExactly(
                new TelemetryReport.TrafficPoint(100, 0, null),
                new TelemetryReport.TrafficPoint(200, 161, 210.0));
        assertThat(report.issues()).singleElement()
                .satisfies(issue -> {
                    assertThat(issue.component()).isEqualTo("API");
                    assertThat(issue.count()).isEqualTo(3);
                });
        assertThat(report.slo().criticalLatencyP95Ms()).isEqualTo(800);
        assertThat(report.generatedAt()).isEqualTo(NOW);
    }

    @Test
    @DisplayName("filtra por entorno de produccion cuando se pide")
    void filtersProductionEnvironment() {
        service.report(TelemetryPeriod.LAST_30_DAYS, TelemetryEnvironment.PRODUCTION);

        List<MultiValueMap<String, String>> eventCalls = sentry.callsTo("events/");
        assertThat(eventCalls).hasSize(4);
        assertThat(eventCalls).allSatisfy(params -> {
            assertThat(params.getFirst("environment")).isEqualTo("production");
            assertThat(params.getFirst("statsPeriod")).isEqualTo("30d");
        });
    }

    @Test
    @DisplayName("reutiliza el reporte mientras no vence el cache")
    void cachesReport() {
        service.report(TelemetryPeriod.LAST_24_HOURS, TelemetryEnvironment.ALL);
        service.report(TelemetryPeriod.LAST_24_HOURS, TelemetryEnvironment.ALL);

        assertThat(sentry.callsTo("issues/")).hasSize(1);
    }

    @Test
    @DisplayName("sin token no consulta Sentry y explica que falta configurarlo")
    void requiresToken() {
        TelemetryService unconfigured = new TelemetryService(sentry, properties(""),
                Clock.fixed(NOW, ZoneOffset.UTC));

        assertThatThrownBy(() -> unconfigured.report(TelemetryPeriod.LAST_24_HOURS, TelemetryEnvironment.ALL))
                .isInstanceOf(TelemetryNotConfiguredException.class);
        assertThat(sentry.calls).isEmpty();
    }

    @Test
    @DisplayName("rechaza periodos y entornos fuera de la lista")
    void rejectsUnknownFilters() {
        assertThatThrownBy(() -> TelemetryPeriod.fromCode("1y"))
                .isInstanceOf(InvalidTelemetryFilterException.class);
        assertThatThrownBy(() -> TelemetryEnvironment.fromCode("staging"))
                .isInstanceOf(InvalidTelemetryFilterException.class);
    }

    // --- Respuestas de Sentry ---------------------------------------------

    /** Doble del cliente: responde con la forma real de la API y registra cada consulta. */
    private static final class FakeSentry extends SentryApiClient {
        private final List<Call> calls = new ArrayList<>();

        private record Call(String resource, MultiValueMap<String, String> params) {
        }

        FakeSentry() {
            super(properties("token-de-prueba"), RestClient.builder());
        }

        @Override
        public JsonNode get(String resource, MultiValueMap<String, String> params) {
            synchronized (calls) {
                calls.add(new Call(resource, params));
            }
            return switch (resource) {
                case "events/" -> events(params);
                case "events-stats/" -> stats(params);
                case "issues/" -> json("""
                        [{"shortId":"RESTOHUB-SERVER-1","title":"IllegalStateException: fallo","level":"error",
                          "count":"3","lastSeen":"2026-11-27T17:21:37Z",
                          "permalink":"https://restohub.sentry.io/issues/1/","project":{"slug":"restohub-server"}}]
                        """);
                default -> throw new IllegalArgumentException(resource);
            };
        }

        List<MultiValueMap<String, String>> callsTo(String resource) {
            synchronized (calls) {
                return calls.stream().filter(call -> call.resource().equals(resource))
                        .map(Call::params).toList();
            }
        }
    }

    private static JsonNode events(MultiValueMap<String, String> params) {
        String dataset = params.getFirst("dataset");
        List<String> fields = params.get("field");
        if ("tracemetrics".equals(dataset)) {
            return json("""
                    {"data":[{"metric.name":"orders_opened","sum(value)":12},
                             {"metric.name":"checkouts_completed","sum(value)":5},
                             {"metric.name":"verificacion_sentry","sum(value)":2}]}
                    """);
        }
        if ("ourlogs".equals(dataset)) {
            return json("""
                    {"data":[{"project":"restohub-clientes","severity":"warn",
                              "message":"Pedido sin conexion en cola","count()":3}]}
                    """);
        }
        if (fields.contains("span.status")) {
            return json("""
                    {"data":[{"span.status":"ok","count()":130},
                             {"span.status":"unauthenticated","count()":29},
                             {"span.status":"not_found","count()":1},
                             {"span.status":"internal_error","count()":1}]}
                    """);
        }
        return json("""
                {"data":[
                  {"project":"restohub-server","transaction":"POST /api/v1/orders","count()":40,"p95(span.duration)":187.9},
                  {"project":"restohub-server","transaction":"POST /api/v1/orders/{id}/checkout","count()":10,"p95(span.duration)":940.5},
                  {"project":"restohub-frontend","transaction":"/login","count()":187,"p95(span.duration)":68.6}]}
                """);
    }

    private static JsonNode stats(MultiValueMap<String, String> params) {
        String dataset = params.getFirst("dataset");
        if ("tracemetrics".equals(dataset)) {
            return json("""
                    {"orders_opened":{"data":[[100,[{"count":0}]],[200,[{"count":12}]]],"order":0},
                     "checkouts_completed":{"data":[[100,[{"count":0}]],[200,[{"count":5}]]],"order":1},
                     "login_failures":{"data":[[100,[{"count":0}]],[200,[{"count":3}]]],"order":2}}
                    """);
        }
        if ("ourlogs".equals(dataset)) {
            return json("""
                    {"info":{"data":[[100,[{"count":51}]],[200,[{"count":5}]]],"order":0},
                     "warn":{"data":[[100,[{"count":0}]],[200,[{"count":3}]]],"order":1},
                     "error":{"data":[[100,[{"count":0}]],[200,[{"count":1}]]],"order":2}}
                    """);
        }
        return json("""
                {"count()":{"data":[[100,[{"count":0}]],[200,[{"count":161}]]]},
                 "p95(span.duration)":{"data":[[100,[{"count":null}]],[200,[{"count":210.0}]]]}}
                """);
    }

    private static SentryTelemetryProperties properties(String token) {
        return new SentryTelemetryProperties("https://us.sentry.io", "restohub", token,
                Duration.ofSeconds(60), Duration.ofSeconds(5));
    }

    private static JsonNode json(String text) {
        try {
            return JSON.readTree(text);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }
}
