package com.callejon9.analytics.web.dto;

import java.math.BigDecimal;

/** Resultado intermedio de la consulta de ingresos y unidades por categoria. */
public record CategoryRevenueAggregate(String categoryName, long units, BigDecimal revenue) {
}
