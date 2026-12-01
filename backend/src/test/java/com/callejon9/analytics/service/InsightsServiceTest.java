package com.callejon9.analytics.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.callejon9.analytics.repository.InsightsQueries.HourCount;
import com.callejon9.analytics.repository.InsightsQueries.ProductPreparation;
import com.callejon9.analytics.repository.InsightsQueries.ProductUnits;
import com.callejon9.analytics.service.InsightsService.Alert;
import com.callejon9.analytics.service.InsightsService.Forecast;
import com.callejon9.analytics.service.InsightsService.Severity;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("UT · pronostico y alertas de analitica")
class InsightsServiceTest {

    // Lunes 30 de noviembre de 2026.
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 30);

    @Test
    @DisplayName("pronostica cada dia con el mismo dia de la semana, pesando mas lo reciente")
    void weightedSameWeekdayForecast() {
        Map<LocalDate, Long> daily = new HashMap<>();
        // Seis semanas con 10 ventas diarias; los lunes de las ultimas 4 semanas: 40, 30, 20, 10 (reciente primero).
        for (int day = 1; day <= 42; day++) {
            daily.put(TODAY.minusDays(day), 10L);
        }
        daily.put(TODAY.minusWeeks(1), 40L);
        daily.put(TODAY.minusWeeks(2), 30L);
        daily.put(TODAY.minusWeeks(3), 20L);
        daily.put(TODAY.minusWeeks(4), 10L);

        Forecast forecast = InsightsService.forecast(daily, TODAY);

        assertThat(forecast.available()).isTrue();
        assertThat(forecast.days()).hasSize(7);
        var monday = forecast.days().get(0);
        // (40*4 + 30*3 + 20*2 + 10*1) / 10 = 30
        assertThat(monday.expected()).isEqualTo(30.0);
        assertThat(monday.low()).isEqualTo(10);
        assertThat(monday.high()).isEqualTo(40);
        assertThat(monday.weekday()).isEqualTo("lunes");
        assertThat(forecast.days().get(1).expected()).isEqualTo(10.0);
        assertThat(forecast.expectedWeekTotal()).isEqualTo(90.0);
    }

    @Test
    @DisplayName("un pico aislado no mueve el pronostico y se reporta como excluido")
    void ignoresIsolatedSpike() {
        Map<LocalDate, Long> daily = new HashMap<>();
        for (int day = 1; day <= 42; day++) {
            daily.put(TODAY.minusDays(day), 20L);
        }
        daily.put(TODAY.minusWeeks(1), 4_500L); // una prueba de carga el lunes pasado

        Forecast forecast = InsightsService.forecast(daily, TODAY);

        assertThat(forecast.days().get(0).expected()).isEqualTo(20.0);
        assertThat(forecast.days().get(0).high()).isEqualTo(20);
        assertThat(forecast.excludedOutliers()).isEqualTo(1);
    }

    @Test
    @DisplayName("no pronostica con menos de dos semanas de ventas")
    void needsTwoWeeks() {
        Map<LocalDate, Long> daily = new HashMap<>();
        for (int day = 1; day <= 9; day++) {
            daily.put(TODAY.minusDays(day), 8L);
        }
        Forecast forecast = InsightsService.forecast(daily, TODAY);
        assertThat(forecast.available()).isFalse();
        assertThat(forecast.reason()).contains("dos semanas");
    }

    @Test
    @DisplayName("avisa si ayer se vendio mucho menos que un dia igual normal, y no avisa si fue normal")
    void yesterdayAgainstSameWeekday() {
        Map<LocalDate, Long> daily = new HashMap<>();
        LocalDate yesterday = TODAY.minusDays(1); // domingo
        for (int week = 1; week <= 4; week++) {
            daily.put(yesterday.minusWeeks(week), 20L);
        }
        daily.put(yesterday, 10L);

        Alert alert = InsightsService.yesterdayAlert(daily, TODAY).orElseThrow();
        assertThat(alert.severity()).isEqualTo(Severity.WARNING);
        assertThat(alert.title()).isEqualTo("Ayer vendiste 50 % menos que un domingo normal");

        daily.put(yesterday, 19L);
        assertThat(InsightsService.yesterdayAlert(daily, TODAY)).isEmpty();
    }

    @Test
    @DisplayName("detecta platillos lentos, al alza y abandonados con muestras suficientes")
    void productAlerts() {
        UUID pozole = UUID.randomUUID();
        UUID flan = UUID.randomUUID();
        UUID tacos = UUID.randomUUID();

        List<Alert> slow = InsightsService.slowerKitchenAlerts(
                List.of(new ProductPreparation(pozole, "Pozole", 8, 18 * 60),
                        new ProductPreparation(flan, "Flan", 3, 30 * 60)),
                List.of(new ProductPreparation(pozole, "Pozole", 20, 12 * 60),
                        new ProductPreparation(flan, "Flan", 20, 5 * 60)));
        assertThat(slow).singleElement().satisfies(alert ->
                assertThat(alert.title()).isEqualTo("Pozole tarda 50 % más en cocina esta semana"));

        List<Alert> trending = InsightsService.trendingAlerts(
                List.of(new ProductUnits(tacos, "Tacos", true, 30, 5), new ProductUnits(flan, "Flan", true, 900, 1)),
                List.of(new ProductUnits(tacos, "Tacos", true, 12, 6), new ProductUnits(flan, "Flan", true, 3, 2)));
        // El flan vendio 900 en un solo dia: es un pico, no una tendencia.
        assertThat(trending).singleElement().satisfies(alert -> assertThat(alert.title()).isEqualTo("Tacos va al alza"));

        List<Alert> dropped = InsightsService.droppedAlerts(
                List.of(),
                List.of(new ProductUnits(flan, "Flan", true, 9, 6), new ProductUnits(pozole, "Pozole", false, 20, 9)));
        assertThat(dropped).singleElement().satisfies(alert ->
                assertThat(alert.title()).isEqualTo("Flan no se ha vendido en 14 días"));
    }

    @Test
    @DisplayName("las horas pico son el promedio diario de las tres horas con mas ventas")
    void peakHours() {
        var peaks = InsightsService.peakHours(List.of(
                new HourCount(13, 56), new HourCount(14, 84), new HourCount(20, 70), new HourCount(9, 7)), 28);
        assertThat(peaks).extracting(InsightsService.PeakHour::hour).containsExactly(14, 20, 13);
        assertThat(peaks.get(0).averageSales()).isEqualTo(3.0);
    }

    @Test
    @DisplayName("un dia atipico no cuenta para horas pico ni para tendencias por platillo")
    void atypicalDaysAreExcluded() {
        Map<LocalDate, Long> daily = new HashMap<>();
        for (int day = 1; day <= 20; day++) {
            daily.put(TODAY.minusDays(day), 20L);
        }
        LocalDate spike = TODAY.minusDays(2);
        daily.put(spike, 5_000L);

        var atypical = InsightsService.atypicalDays(daily);
        assertThat(atypical).containsExactly(spike);

        var hours = InsightsService.hourTotals(List.of(
                new com.callejon9.analytics.repository.InsightsQueries.DayHourCount(spike, 19, 4_900),
                new com.callejon9.analytics.repository.InsightsQueries.DayHourCount(TODAY.minusDays(3), 19, 4),
                new com.callejon9.analytics.repository.InsightsQueries.DayHourCount(TODAY.minusDays(3), 14, 9)),
                atypical);
        assertThat(hours).extracting(HourCount::sales).containsExactlyInAnyOrder(4L, 9L);

        UUID refresco = UUID.randomUUID();
        var units = InsightsService.unitsBetween(List.of(
                new com.callejon9.analytics.repository.InsightsQueries.ProductDayUnits(refresco, "Refresco", true, spike, 3_000),
                new com.callejon9.analytics.repository.InsightsQueries.ProductDayUnits(refresco, "Refresco", true, TODAY.minusDays(3), 4)),
                TODAY.minusDays(7), TODAY, atypical);
        assertThat(units).singleElement().satisfies(row -> {
            assertThat(row.units()).isEqualTo(4);
            assertThat(row.days()).isEqualTo(1);
        });
    }
}
