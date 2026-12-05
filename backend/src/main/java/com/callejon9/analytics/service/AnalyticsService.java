package com.callejon9.analytics.service;

import com.callejon9.analytics.repository.AnalyticsRepository;
import com.callejon9.analytics.repository.DailySalesProjection;
import com.callejon9.analytics.repository.HourlySalesProjection;
import com.callejon9.analytics.repository.PeriodTotalsProjection;
import com.callejon9.analytics.web.dto.AnalyticsResponse;
import com.callejon9.analytics.web.dto.AnalyticsSummary;
import com.callejon9.analytics.web.dto.CategoryRevenueAggregate;
import com.callejon9.analytics.web.dto.CategoryRevenueRow;
import com.callejon9.analytics.web.dto.PaymentMixAggregate;
import com.callejon9.analytics.web.dto.PaymentMixRow;
import com.callejon9.analytics.web.dto.ParetoRow;
import com.callejon9.analytics.web.dto.ProductProfitabilityRow;
import com.callejon9.analytics.web.dto.ProductRevenueAggregate;
import com.callejon9.analytics.web.dto.SalesByDayRow;
import com.callejon9.analytics.web.dto.SalesByHourRow;
import com.callejon9.analytics.web.dto.TopProductRow;
import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.repository.ProductRepository;
import com.callejon9.catalog.service.RecipeService;
import com.callejon9.inventory.domain.InventoryItem;
import com.callejon9.shared.time.BusinessCalendar;
import com.callejon9.shared.time.InstantRange;
import com.callejon9.shared.time.TenantCalendar;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Calcula los tres conjuntos de datos de la pantalla de analitica: Pareto de
 * productos, ventas por dia y mezcla de metodos de pago.
 *
 * El rango se resuelve en la zona horaria del negocio (ver
 * {@link BusinessCalendar}), igual que el historial de ventas. Sin parametros
 * el rango por defecto son los ultimos 7 dias terminando hoy; con solo uno de
 * los dos limites, el otro se completa relativo a ese limite (siete dias
 * antes de {@code to}, u hoy si falta {@code to}).
 *
 * Los porcentajes de las tres respuestas viajan en escala 0-100, nunca 0-1.
 */
@Service
public class AnalyticsService {

    /** Productos que se muestran individualmente en el Pareto; el resto se pliega en "Otros". */
    static final int TOP_PRODUCTS_LIMIT = 12;
    static final String OTHERS_LABEL = "Otros";
    /** Productos del ranking de mas vendidos por unidades. */
    static final int TOP_SELLERS_LIMIT = 5;

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final int SHARE_SCALE = 2;

    private final AnalyticsRepository analyticsRepository;
    private final BusinessCalendar businessCalendar;
    private final ProductRepository productRepository;
    private final RecipeService recipeService;

    public AnalyticsService(AnalyticsRepository analyticsRepository, BusinessCalendar businessCalendar) {
        this(analyticsRepository, businessCalendar, null, null);
    }

    @Autowired
    public AnalyticsService(
            AnalyticsRepository analyticsRepository,
            BusinessCalendar businessCalendar,
            ProductRepository productRepository,
            RecipeService recipeService) {
        this.analyticsRepository = analyticsRepository;
        this.businessCalendar = businessCalendar;
        this.productRepository = productRepository;
        this.recipeService = recipeService;
    }

    @Transactional(readOnly = true)
    public AnalyticsResponse getAnalytics(LocalDate from, LocalDate to) {
        TenantCalendar calendar = businessCalendar.current();
        LocalDate today = calendar.today();
        LocalDate effectiveTo = to != null ? to : today;
        LocalDate effectiveFrom = from != null ? from : effectiveTo.minusDays(6);

        InstantRange range = calendar.toInstantRange(effectiveFrom, effectiveTo);

        long spanDays = Math.max(1L, ChronoUnit.DAYS.between(effectiveFrom, effectiveTo) + 1L);
        LocalDate previousTo = effectiveFrom.minusDays(1);
        LocalDate previousFrom = previousTo.minusDays(spanDays - 1L);
        InstantRange previousRange = calendar.toInstantRange(previousFrom, previousTo);

        return new AnalyticsResponse(
                buildPareto(range),
                buildSalesByDay(range, effectiveFrom, effectiveTo, calendar.zone()),
                buildPaymentMix(range),
                buildTopProducts(range),
                buildSummary(range, previousRange),
                buildSalesByHour(range, calendar.zone()),
                buildCategoryBreakdown(range),
                buildProfitability(range));
    }

    private List<ProductProfitabilityRow> buildProfitability(InstantRange range) {
        if (productRepository == null || recipeService == null) {
            return List.of();
        }
        List<Product> allProducts = productRepository.findAllByOrderByName();
        if (allProducts == null || allProducts.isEmpty()) {
            return List.of();
        }
        Map<UUID, InventoryItem> inventoryById = recipeService.loadInventoryMap();
        Map<String, BigDecimal> unitCostByName = new HashMap<>();
        for (Product product : allProducts) {
            if (product.getRecipeIngredients() != null && !product.getRecipeIngredients().isEmpty()) {
                var eval = recipeService.evaluate(product, inventoryById);
                unitCostByName.put(product.getName().toLowerCase(), eval.recipeCost());
            }
        }
        if (unitCostByName.isEmpty()) {
            return List.of();
        }

        List<TopProductRow> sold = analyticsRepository.productUnitsSold(range.start(), range.endExclusive());
        if (sold == null || sold.isEmpty()) {
            return List.of();
        }

        List<ProductProfitabilityRow> rows = new ArrayList<>();
        for (TopProductRow row : sold) {
            BigDecimal unitRecipeCost = unitCostByName.get(row.productName().toLowerCase());
            if (unitRecipeCost == null) {
                continue;
            }
            BigDecimal revenue = safeAmount(row.revenue());
            BigDecimal estimatedCost = unitRecipeCost
                    .multiply(BigDecimal.valueOf(row.quantity()))
                    .setScale(SHARE_SCALE, RoundingMode.HALF_UP);
            BigDecimal grossProfit = revenue.subtract(estimatedCost).setScale(SHARE_SCALE, RoundingMode.HALF_UP);
            BigDecimal marginPercent = revenue.signum() > 0
                    ? grossProfit.multiply(HUNDRED).divide(revenue, 1, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(1, RoundingMode.HALF_UP);
            rows.add(new ProductProfitabilityRow(
                    row.productName(), row.quantity(), revenue, estimatedCost, grossProfit, marginPercent));
        }
        rows.sort(Comparator.comparing(ProductProfitabilityRow::grossProfit).reversed());
        return List.copyOf(rows);
    }

    /** Los {@value #TOP_SELLERS_LIMIT} productos con mas unidades vendidas del rango. */
    private List<TopProductRow> buildTopProducts(InstantRange range) {
        List<TopProductRow> rows = analyticsRepository.productUnitsSold(range.start(), range.endExclusive());
        return rows.size() <= TOP_SELLERS_LIMIT ? rows : List.copyOf(rows.subList(0, TOP_SELLERS_LIMIT));
    }

    /**
     * Cada porcentaje se redondea a 2 decimales, salvo el ultimo renglon: su
     * {@code revenueShare} se calcula como el residuo (100 menos lo ya
     * acumulado) en vez de dividir de nuevo, para que la suma de las
     * columnas cierre exactamente en 100.00 pese al redondeo de las demas
     * filas, y su {@code cumulativeShare} sea exactamente 100.00.
     */
    private List<ParetoRow> buildPareto(InstantRange range) {
        List<ProductRevenueAggregate> aggregates =
                analyticsRepository.productRevenue(range.start(), range.endExclusive());
        if (aggregates.isEmpty()) {
            return List.of();
        }

        BigDecimal totalRevenue = analyticsRepository.totalProductRevenue(range.start(), range.endExclusive());
        if (totalRevenue == null || totalRevenue.signum() == 0) {
            return List.of();
        }

        List<ProductRevenueAggregate> rows = foldIntoTopAndOthers(aggregates);

        List<ParetoRow> result = new ArrayList<>(rows.size());
        BigDecimal cumulative = BigDecimal.ZERO;
        for (int i = 0; i < rows.size(); i++) {
            ProductRevenueAggregate row = rows.get(i);
            boolean isLast = i == rows.size() - 1;

            BigDecimal share = isLast
                    ? HUNDRED.subtract(cumulative)
                    : row.revenue().multiply(HUNDRED).divide(totalRevenue, SHARE_SCALE, RoundingMode.HALF_UP);
            cumulative = isLast ? HUNDRED.setScale(SHARE_SCALE, RoundingMode.HALF_UP) : cumulative.add(share);

            result.add(new ParetoRow(row.productName(), row.revenue(), share, cumulative));
        }
        return result;
    }

    /** Conserva los {@value #TOP_PRODUCTS_LIMIT} productos de mayor ingreso; el resto se suma en una fila "Otros". */
    private List<ProductRevenueAggregate> foldIntoTopAndOthers(List<ProductRevenueAggregate> aggregates) {
        if (aggregates.size() <= TOP_PRODUCTS_LIMIT) {
            return aggregates;
        }

        List<ProductRevenueAggregate> top = aggregates.subList(0, TOP_PRODUCTS_LIMIT);
        List<ProductRevenueAggregate> rest = aggregates.subList(TOP_PRODUCTS_LIMIT, aggregates.size());

        BigDecimal othersRevenue = rest.stream()
                .map(ProductRevenueAggregate::revenue)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<ProductRevenueAggregate> folded = new ArrayList<>(top);
        folded.add(new ProductRevenueAggregate(OTHERS_LABEL, othersRevenue));
        return folded;
    }

    /** Un renglon por dia del rango solicitado, incluyendo los que no tuvieron ninguna venta. */
    private List<SalesByDayRow> buildSalesByDay(InstantRange range, LocalDate from, LocalDate to, ZoneId zone) {
        List<DailySalesProjection> daysWithSales =
                analyticsRepository.dailySales(range.start(), range.endExclusive(), zone.getId());

        Map<LocalDate, DailySalesProjection> byDay = new HashMap<>();
        for (DailySalesProjection row : daysWithSales) {
            byDay.put(row.getDay(), row);
        }

        List<SalesByDayRow> result = new ArrayList<>();
        for (LocalDate day = from; !day.isAfter(to); day = day.plusDays(1)) {
            DailySalesProjection row = byDay.get(day);
            BigDecimal total = row != null ? row.getTotal() : BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
            long count = row != null ? row.getCnt() : 0L;
            result.add(new SalesByDayRow(day, total, count));
        }
        return result;
    }

    private List<PaymentMixRow> buildPaymentMix(InstantRange range) {
        List<PaymentMixAggregate> aggregates = analyticsRepository.paymentMix(range.start(), range.endExclusive());
        if (aggregates.isEmpty()) {
            return List.of();
        }

        BigDecimal grandTotal = aggregates.stream()
                .map(PaymentMixAggregate::total)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<PaymentMixRow> result = new ArrayList<>(aggregates.size());
        for (PaymentMixAggregate aggregate : aggregates) {
            BigDecimal share = grandTotal.signum() == 0
                    ? BigDecimal.ZERO.setScale(SHARE_SCALE, RoundingMode.UNNECESSARY)
                    : aggregate.total().multiply(HUNDRED).divide(grandTotal, SHARE_SCALE, RoundingMode.HALF_UP);
            result.add(new PaymentMixRow(aggregate.method(), aggregate.count(), aggregate.total(), share));
        }
        return result;
    }

    private AnalyticsSummary buildSummary(InstantRange currentRange, InstantRange previousRange) {
        PeriodTotalsProjection current = analyticsRepository.periodTotals(currentRange.start(), currentRange.endExclusive());
        PeriodTotalsProjection previous = analyticsRepository.periodTotals(previousRange.start(), previousRange.endExclusive());

        BigDecimal totalRevenue = safeAmount(current != null ? current.getTotal() : null);
        BigDecimal previousRevenue = safeAmount(previous != null ? previous.getTotal() : null);
        BigDecimal totalTips = safeAmount(current != null ? current.getTips() : null);
        long salesCount = current != null && current.getCnt() != null ? current.getCnt() : 0L;
        long previousSalesCount = previous != null && previous.getCnt() != null ? previous.getCnt() : 0L;

        BigDecimal averageTicket = salesCount > 0
                ? totalRevenue.divide(BigDecimal.valueOf(salesCount), SHARE_SCALE, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(SHARE_SCALE, RoundingMode.UNNECESSARY);
        BigDecimal previousAverageTicket = previousSalesCount > 0
                ? previousRevenue.divide(BigDecimal.valueOf(previousSalesCount), SHARE_SCALE, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(SHARE_SCALE, RoundingMode.UNNECESSARY);

        Long units = analyticsRepository.totalUnitsSold(currentRange.start(), currentRange.endExclusive());
        long totalUnitsSold = units != null ? units : 0L;

        return new AnalyticsSummary(
                totalRevenue,
                previousRevenue,
                percentChange(totalRevenue, previousRevenue),
                totalTips,
                salesCount,
                previousSalesCount,
                percentChange(BigDecimal.valueOf(salesCount), BigDecimal.valueOf(previousSalesCount)),
                averageTicket,
                previousAverageTicket,
                percentChange(averageTicket, previousAverageTicket),
                totalUnitsSold);
    }

    /** 24 renglones (0-23h) en la zona horaria del negocio, rellenando horas sin venta con cero. */
    private List<SalesByHourRow> buildSalesByHour(InstantRange range, ZoneId zone) {
        List<HourlySalesProjection> rows = analyticsRepository.hourlySales(range.start(), range.endExclusive(), zone.getId());
        Map<Integer, HourlySalesProjection> byHour = new HashMap<>();
        if (rows != null) {
            for (HourlySalesProjection row : rows) {
                if (row.getHour() != null) {
                    byHour.put(row.getHour(), row);
                }
            }
        }
        List<SalesByHourRow> result = new ArrayList<>(24);
        for (int hour = 0; hour < 24; hour++) {
            HourlySalesProjection row = byHour.get(hour);
            BigDecimal total = row != null && row.getTotal() != null
                    ? row.getTotal()
                    : BigDecimal.ZERO.setScale(2, RoundingMode.UNNECESSARY);
            long count = row != null && row.getCnt() != null ? row.getCnt() : 0L;
            result.add(new SalesByHourRow(hour, total, count));
        }
        return result;
    }

    private List<CategoryRevenueRow> buildCategoryBreakdown(InstantRange range) {
        List<CategoryRevenueAggregate> aggregates =
                analyticsRepository.categoryRevenue(range.start(), range.endExclusive());
        if (aggregates == null || aggregates.isEmpty()) {
            return List.of();
        }
        BigDecimal grandTotal = aggregates.stream()
                .map(CategoryRevenueAggregate::revenue)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<CategoryRevenueRow> result = new ArrayList<>(aggregates.size());
        for (CategoryRevenueAggregate agg : aggregates) {
            BigDecimal share = grandTotal.signum() == 0
                    ? BigDecimal.ZERO.setScale(SHARE_SCALE, RoundingMode.UNNECESSARY)
                    : agg.revenue().multiply(HUNDRED).divide(grandTotal, SHARE_SCALE, RoundingMode.HALF_UP);
            result.add(new CategoryRevenueRow(agg.categoryName(), agg.units(), agg.revenue(), share));
        }
        return result;
    }

    private BigDecimal safeAmount(BigDecimal value) {
        return value != null ? value.setScale(SHARE_SCALE, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(SHARE_SCALE, RoundingMode.UNNECESSARY);
    }

    /** Variacion porcentual contra el periodo anterior; null si el periodo previo no tuvo actividad. */
    private BigDecimal percentChange(BigDecimal current, BigDecimal previous) {
        if (previous == null || previous.signum() == 0) {
            return null;
        }
        return current.subtract(previous)
                .multiply(HUNDRED)
                .divide(previous, 1, RoundingMode.HALF_UP);
    }
}
