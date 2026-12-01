package com.callejon9.analytics.web.dto;

import java.math.BigDecimal;

/** Participacion de ingresos y unidades vendidas de una categoria del menu. */
public record CategoryRevenueRow(
        String categoryName,
        long units,
        BigDecimal revenue,
        BigDecimal share) {
}
