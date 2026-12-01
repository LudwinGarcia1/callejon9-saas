package com.callejon9.analytics.web.dto;

import java.math.BigDecimal;

/**
 * Resumen ejecutivo del rango consultado con comparativa automatica contra
 * el periodo inmediatamente anterior de igual duracion.
 */
public record AnalyticsSummary(
        BigDecimal totalRevenue,
        BigDecimal previousRevenue,
        BigDecimal revenueChangePercent,
        BigDecimal totalTips,
        long salesCount,
        long previousSalesCount,
        BigDecimal salesCountChangePercent,
        BigDecimal averageTicket,
        BigDecimal previousAverageTicket,
        BigDecimal averageTicketChangePercent,
        long totalUnitsSold) {
}
