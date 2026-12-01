package com.callejon9.analytics.repository;

import java.math.BigDecimal;

/**
 * Proyeccion de totales agregados (conteo, total cobrado y propinas) para un
 * periodo dado, usada para calcular KPIs y comparativa contra el periodo anterior.
 */
public interface PeriodTotalsProjection {

    Long getCnt();

    BigDecimal getTotal();

    BigDecimal getTips();
}
