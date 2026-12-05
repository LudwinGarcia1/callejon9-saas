package com.callejon9.analytics.web.dto;

import java.math.BigDecimal;

/** Rentabilidad real por platillo basada en el costo de su receta / escandallo. */
public record ProductProfitabilityRow(
        String productName,
        long unitsSold,
        BigDecimal revenue,
        BigDecimal estimatedCost,
        BigDecimal grossProfit,
        BigDecimal marginPercent) {
}
