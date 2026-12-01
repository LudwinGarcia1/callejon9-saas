package com.callejon9.platform.telemetry.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("Estado publico: historial diario")
class PublicStatusServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Test
    @DisplayName("la disponibilidad cuenta solo 5xx y un dia sin trafico queda sin dato")
    void dailyAvailability() throws Exception {
        // 1 dic: 990 ok + 9 unauthenticated + 1 internal_error; 2 dic: sin trafico; 3 dic: 100 ok.
        JsonNode byStatus = JSON.readTree("""
                {"ok":{"data":[[1796083200,[{"count":990}]],[1796169600,[{"count":0}]],[1796256000,[{"count":100}]]]},
                 "unauthenticated":{"data":[[1796083200,[{"count":9}]],[1796169600,[{"count":0}]],[1796256000,[{"count":0}]]]},
                 "internal_error":{"data":[[1796083200,[{"count":1}]],[1796169600,[{"count":0}]],[1796256000,[{"count":0}]]]}}
                """);
        JsonNode latency = JSON.readTree("""
                {"data":[[1796083200,[{"count":240.5}]],[1796169600,[{"count":null}]],[1796256000,[{"count":180}]]]}
                """);

        PublicStatusService.History history = PublicStatusService.toHistory(byStatus, latency);

        assertThat(history.available()).isTrue();
        assertThat(history.days()).hasSize(3);
        assertThat(history.days().get(0).date()).isEqualTo(LocalDate.of(2026, 12, 1));
        assertThat(history.days().get(0).availability()).isCloseTo(99.9, within(0.0001));
        assertThat(history.days().get(0).p95Ms()).isEqualTo(240.5);
        assertThat(history.days().get(1).availability()).isNull();
        assertThat(history.days().get(1).p95Ms()).isNull();
        assertThat(history.availabilityLast24h()).isEqualTo(100.0);
        assertThat(history.availability90d()).isCloseTo(100.0 * 1099 / 1100, within(0.0001));
    }
}
