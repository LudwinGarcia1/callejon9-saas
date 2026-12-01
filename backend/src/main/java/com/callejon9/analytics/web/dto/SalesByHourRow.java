package com.callejon9.analytics.web.dto;

import java.math.BigDecimal;

/** Ventas agrupadas por hora del dia (0-23) en la zona horaria del negocio. */
public record SalesByHourRow(int hour, BigDecimal total, long count) {
}
