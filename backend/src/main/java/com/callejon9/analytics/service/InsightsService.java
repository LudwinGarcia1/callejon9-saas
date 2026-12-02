package com.callejon9.analytics.service;

import com.callejon9.analytics.repository.InsightsQueries;
import com.callejon9.analytics.repository.InsightsQueries.DayCount;
import com.callejon9.analytics.repository.InsightsQueries.DayHourCount;
import com.callejon9.analytics.repository.InsightsQueries.ProductDayUnits;
import com.callejon9.analytics.repository.InsightsQueries.HourCount;
import com.callejon9.analytics.repository.InsightsQueries.ProductPreparation;
import com.callejon9.analytics.repository.InsightsQueries.ProductUnits;
import com.callejon9.shared.time.BusinessCalendar;
import com.callejon9.shared.time.InstantRange;
import com.callejon9.shared.time.TenantCalendar;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Pronostico de demanda y alertas para quien administra el restaurante.
 *
 * <p>Todo se calcula en nuestro servidor con las ventas y los tiempos de
 * cocina del propio restaurante (RLS); nada sale a servicios externos. Los
 * modelos son deliberadamente simples y explicables: un gerente debe poder
 * entender por que el sistema dice lo que dice.
 *
 * <ul>
 *   <li><b>Pronostico:</b> para cada dia de la proxima semana, promedio
 *       ponderado del mismo dia de la semana en las ultimas 4 semanas (4, 3,
 *       2, 1: la mas reciente pesa mas), con el minimo y maximo observados
 *       como rango.</li>
 *   <li><b>Alertas:</b> solo cuando el dato es claro (umbrales y muestras
 *       minimas), para no generar ruido.</li>
 * </ul>
 */
@Service
public class InsightsService {

    static final int HISTORY_DAYS = 56;
    static final int FORECAST_DAYS = 7;
    static final int MIN_DAYS_WITH_SALES = 10;
    static final int[] WEEK_WEIGHTS = {4, 3, 2, 1};
    static final double OUTLIER_FACTOR = 3.0;
    private static final Locale ES = Locale.forLanguageTag("es-MX");

    public enum Severity { WARNING, INFO, GOOD }

    public record ForecastDay(LocalDate date, String weekday, double expected, long low, long high) {
    }

    /** {@code excludedOutliers}: dias atipicos (mas de 3 veces su mediana) que no entraron al promedio. */
    public record Forecast(boolean available, String reason, List<ForecastDay> days, double expectedWeekTotal,
                           int excludedOutliers) {
    }

    public record PeakHour(int hour, double averageSales) {
    }

    public record Alert(Severity severity, String title, String detail) {
    }

    /** {@code atypicalDays}: dias con mas de 3 veces la mediana de ventas, excluidos de horas pico y tendencias. */
    public record Insights(Instant generatedAt, Forecast forecast, List<PeakHour> peakHours, List<Alert> alerts,
                           int atypicalDays) {
    }

    private final InsightsQueries queries;
    private final BusinessCalendar businessCalendar;
    private final Clock clock;

    @Autowired
    public InsightsService(InsightsQueries queries, BusinessCalendar businessCalendar) {
        this(queries, businessCalendar, Clock.systemUTC());
    }

    InsightsService(InsightsQueries queries, BusinessCalendar businessCalendar, Clock clock) {
        this.queries = queries;
        this.businessCalendar = businessCalendar;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Insights insights() {
        TenantCalendar calendar = businessCalendar.current();
        String zone = calendar.zone().getId();
        LocalDate today = calendar.today();
        Instant now = clock.instant();

        // Historial hasta ayer: el dia en curso esta incompleto y sesgaria todo a la baja.
        InstantRange history = calendar.toInstantRange(today.minusDays(HISTORY_DAYS), today.minusDays(1));
        Map<LocalDate, Long> daily = queries.salesPerDay(history.start(), history.endExclusive(), zone).stream()
                .collect(Collectors.toMap(DayCount::day, DayCount::sales));

        // Un dia atipico (una prueba de carga, un evento privado) no debe pasar por tendencia ni por hora pico.
        java.util.Set<LocalDate> atypical = atypicalDays(daily);

        InstantRange last28 = calendar.toInstantRange(today.minusDays(28), today.minusDays(1));
        List<HourCount> hours = hourTotals(
                queries.salesPerDayHour(last28.start(), last28.endExclusive(), zone), atypical);
        long atypicalIn28 = atypical.stream().filter(day -> !day.isBefore(today.minusDays(28))).count();

        InstantRange history56 = calendar.toInstantRange(today.minusDays(HISTORY_DAYS), today);
        List<ProductDayUnits> productDays =
                queries.unitsPerProductPerDay(history56.start(), history56.endExclusive(), zone);
        InstantRange last7 = calendar.toInstantRange(today.minusDays(7), today);
        InstantRange prep30 = calendar.toInstantRange(today.minusDays(37), today.minusDays(8));

        List<Alert> alerts = new ArrayList<>();
        yesterdayAlert(daily, today).ifPresent(alerts::add);
        alerts.addAll(slowerKitchenAlerts(
                queries.preparationPerProduct(last7.start(), last7.endExclusive()),
                queries.preparationPerProduct(prep30.start(), prep30.endExclusive())));
        alerts.addAll(trendingAlerts(
                unitsBetween(productDays, today.minusDays(7), today, atypical),
                unitsBetween(productDays, today.minusDays(14), today.minusDays(8), atypical)));
        alerts.addAll(droppedAlerts(
                unitsBetween(productDays, today.minusDays(14), today, java.util.Set.of()),
                unitsBetween(productDays, today.minusDays(HISTORY_DAYS), today.minusDays(15), atypical)));
        alerts.sort(Comparator.comparing(Alert::severity));

        return new Insights(now, forecast(daily, today), peakHours(hours, (int) (28 - atypicalIn28)), alerts,
                atypical.size());
    }

    // --- Dias atipicos ----------------------------------------------------

    /** Dias con mas de {@link #OUTLIER_FACTOR} veces la mediana de los dias con venta. */
    static java.util.Set<LocalDate> atypicalDays(Map<LocalDate, Long> daily) {
        long[] withSales = daily.values().stream().filter(count -> count > 0).mapToLong(Long::longValue)
                .sorted().toArray();
        if (withSales.length < 5) {
            return java.util.Set.of();
        }
        double median = median(withSales);
        return daily.entrySet().stream()
                .filter(entry -> entry.getValue() > OUTLIER_FACTOR * median)
                .map(Map.Entry::getKey)
                .collect(Collectors.toUnmodifiableSet());
    }

    static List<HourCount> hourTotals(List<DayHourCount> rows, java.util.Set<LocalDate> atypical) {
        Map<Integer, Long> totals = new HashMap<>();
        for (DayHourCount row : rows) {
            if (!atypical.contains(row.day())) {
                totals.merge(row.hour(), row.sales(), Long::sum);
            }
        }
        return totals.entrySet().stream().map(entry -> new HourCount(entry.getKey(), entry.getValue())).toList();
    }

    /** Unidades y dias con venta por producto entre {@code from} (incl.) y {@code to} (excl.), sin dias atipicos. */
    static List<ProductUnits> unitsBetween(List<ProductDayUnits> rows, LocalDate from, LocalDate to,
                                           java.util.Set<LocalDate> atypical) {
        Map<UUID, long[]> totals = new HashMap<>();
        Map<UUID, ProductDayUnits> any = new HashMap<>();
        for (ProductDayUnits row : rows) {
            if (row.day().isBefore(from) || !row.day().isBefore(to) || atypical.contains(row.day())) {
                continue;
            }
            long[] sum = totals.computeIfAbsent(row.productId(), id -> new long[2]);
            sum[0] += row.units();
            sum[1] += 1;
            any.putIfAbsent(row.productId(), row);
        }
        return totals.entrySet().stream()
                .map(entry -> {
                    ProductDayUnits sample = any.get(entry.getKey());
                    return new ProductUnits(entry.getKey(), sample.name(), sample.active(),
                            entry.getValue()[0], entry.getValue()[1]);
                })
                .toList();
    }

    // --- Pronostico ------------------------------------------------------

    static Forecast forecast(Map<LocalDate, Long> daily, LocalDate today) {
        long daysWithSales = daily.values().stream().filter(count -> count > 0).count();
        LocalDate firstSale = daily.keySet().stream().min(LocalDate::compareTo).orElse(null);
        if (firstSale == null || daysWithSales < MIN_DAYS_WITH_SALES
                || firstSale.isAfter(today.minusDays(14))) {
            return new Forecast(false,
                    "Hace falta al menos dos semanas de ventas para pronosticar la demanda.", List.of(), 0, 0);
        }

        List<ForecastDay> days = new ArrayList<>();
        double weekTotal = 0;
        int excluded = 0;
        for (int offset = 0; offset < FORECAST_DAYS; offset++) {
            LocalDate date = today.plusDays(offset);
            List<long[]> samples = new ArrayList<>(); // {valor, peso}
            for (int week = 1; week <= WEEK_WEIGHTS.length; week++) {
                LocalDate sameWeekday = date.minusWeeks(week);
                // Semanas sin historial (antes de abrir o futuras al hoy) no cuentan como cero.
                if (sameWeekday.isBefore(firstSale) || !sameWeekday.isBefore(today)) {
                    continue;
                }
                samples.add(new long[] {daily.getOrDefault(sameWeekday, 0L), WEEK_WEIGHTS[week - 1]});
            }
            // Un pico aislado (una prueba de carga, un evento privado) no debe mover toda la semana.
            if (samples.size() >= 3) {
                double median = median(samples.stream().mapToLong(sample -> sample[0]).sorted().toArray());
                if (median > 0) {
                    int before = samples.size();
                    samples.removeIf(sample -> sample[0] > OUTLIER_FACTOR * median);
                    excluded += before - samples.size();
                }
            }
            if (samples.isEmpty()) {
                continue;
            }
            double weighted = 0;
            int weights = 0;
            long low = Long.MAX_VALUE;
            long high = 0;
            for (long[] sample : samples) {
                weighted += sample[0] * sample[1];
                weights += (int) sample[1];
                low = Math.min(low, sample[0]);
                high = Math.max(high, sample[0]);
            }
            double expected = weighted / weights;
            weekTotal += expected;
            days.add(new ForecastDay(date, weekdayName(date.getDayOfWeek()), round1(expected), low, high));
        }
        return new Forecast(true, null, days, round1(weekTotal), excluded);
    }

    static List<PeakHour> peakHours(List<HourCount> hours, int days) {
        return hours.stream()
                .filter(hour -> hour.sales() > 0)
                .sorted(Comparator.comparingLong(HourCount::sales).reversed().thenComparingInt(HourCount::hour))
                .limit(3)
                .map(hour -> new PeakHour(hour.hour(), round1((double) hour.sales() / days)))
                .toList();
    }

    // --- Alertas ---------------------------------------------------------

    /** Ayer contra el promedio del mismo dia de la semana en las 4 semanas previas. */
    static Optional<Alert> yesterdayAlert(Map<LocalDate, Long> daily, LocalDate today) {
        LocalDate yesterday = today.minusDays(1);
        List<Long> baseline = new ArrayList<>();
        for (int week = 1; week <= 4; week++) {
            Long value = daily.get(yesterday.minusWeeks(week));
            if (value != null) {
                baseline.add(value);
            }
        }
        if (baseline.size() < 3) {
            return Optional.empty();
        }
        double normal = baseline.stream().mapToLong(Long::longValue).average().orElse(0);
        if (normal < 5) {
            return Optional.empty();
        }
        long actual = daily.getOrDefault(yesterday, 0L);
        double ratio = actual / normal;
        String weekday = weekdayName(yesterday.getDayOfWeek());
        if (ratio <= 0.7) {
            return Optional.of(new Alert(Severity.WARNING,
                    "Ayer vendiste " + percent(1 - ratio) + " menos que un " + weekday + " normal",
                    actual + " ventas contra " + Math.round(normal)
                            + " de promedio. Revisa si hubo un problema de servicio, clima o personal."));
        }
        if (ratio >= 1.4) {
            return Optional.of(new Alert(Severity.GOOD,
                    "Ayer vendiste " + percent(ratio - 1) + " más que un " + weekday + " normal",
                    actual + " ventas contra " + Math.round(normal) + " de promedio."));
        }
        return Optional.empty();
    }

    private record Slowdown(ProductPreparation now, ProductPreparation before, double ratio) {
    }

    /** Platillos que esta semana tardan al menos 40 % mas en cocina que en el mes anterior. */
    static List<Alert> slowerKitchenAlerts(List<ProductPreparation> lastWeek, List<ProductPreparation> before) {
        Map<UUID, ProductPreparation> previous = before.stream()
                .collect(Collectors.toMap(ProductPreparation::productId, Function.identity()));
        List<Slowdown> slowdowns = new ArrayList<>();
        for (ProductPreparation now : lastWeek) {
            ProductPreparation old = previous.get(now.productId());
            if (now.samples() >= 5 && old != null && old.samples() >= 5 && old.p75Seconds() > 0) {
                double ratio = now.p75Seconds() / old.p75Seconds();
                if (ratio >= 1.4) {
                    slowdowns.add(new Slowdown(now, old, ratio));
                }
            }
        }
        return slowdowns.stream()
                .sorted(Comparator.comparingDouble(Slowdown::ratio).reversed())
                .limit(3)
                .map(slow -> new Alert(Severity.WARNING,
                        slow.now().name() + " tarda " + percent(slow.ratio() - 1) + " más en cocina esta semana",
                        "Queda listo en " + minutes(slow.now().p75Seconds()) + " (p75) contra "
                                + minutes(slow.before().p75Seconds())
                                + " el mes anterior. Revisa insumos o la estación."))
                .toList();
    }

    /** Platillos que se venden al menos el doble que la semana anterior. */
    static List<Alert> trendingAlerts(List<ProductUnits> lastWeek, List<ProductUnits> previousWeek) {
        Map<UUID, Long> previous = previousWeek.stream()
                .collect(Collectors.toMap(ProductUnits::productId, ProductUnits::units));
        return lastWeek.stream()
                // Al menos 3 dias distintos: un solo dia anomalo no es una tendencia.
                .filter(now -> now.units() >= 5 && now.days() >= 3
                        && now.units() >= 2 * previous.getOrDefault(now.productId(), 0L)
                        && previous.getOrDefault(now.productId(), 0L) > 0)
                .sorted(Comparator.comparingLong(ProductUnits::units).reversed())
                .limit(2)
                .map(now -> new Alert(Severity.GOOD,
                        now.name() + " va al alza",
                        now.units() + " vendidos esta semana contra " + previous.get(now.productId())
                                + " la anterior. Asegura insumos para mantenerlo disponible."))
                .toList();
    }

    /** Platillos activos que se vendian y llevan 14 dias sin venderse. */
    static List<Alert> droppedAlerts(List<ProductUnits> recent, List<ProductUnits> before) {
        Map<UUID, Long> recentUnits = recent.stream()
                .collect(Collectors.toMap(ProductUnits::productId, ProductUnits::units));
        Map<UUID, ProductUnits> beforeById = new HashMap<>();
        before.forEach(row -> beforeById.put(row.productId(), row));
        return beforeById.values().stream()
                .filter(row -> row.active() && row.units() >= 5 && recentUnits.getOrDefault(row.productId(), 0L) == 0)
                .sorted(Comparator.comparingLong(ProductUnits::units).reversed())
                .limit(3)
                .map(row -> new Alert(Severity.INFO,
                        row.name() + " no se ha vendido en 14 días",
                        "Antes se vendían " + row.units() + " en seis semanas. ¿Falta un insumo o conviene sacarlo del menú?"))
                .toList();
    }

    // --- Formato ---------------------------------------------------------

    private static String weekdayName(DayOfWeek day) {
        return day.getDisplayName(TextStyle.FULL, ES);
    }

    private static String percent(double fraction) {
        return Math.round(fraction * 100) + " %";
    }

    private static String minutes(double seconds) {
        return Math.round(seconds / 60) + " min";
    }

    private static double median(long[] sorted) {
        int middle = sorted.length / 2;
        return sorted.length % 2 == 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2.0;
    }

    private static double round1(double value) {
        return Math.round(value * 10) / 10.0;
    }
}
