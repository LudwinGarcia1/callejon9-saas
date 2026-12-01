package com.callejon9.analytics.repository;

import java.math.BigDecimal;

/**
 * Proyeccion de la consulta nativa agrupada por hora del dia (0-23) en la
 * zona horaria del restaurante.
 */
public interface HourlySalesProjection {

    Integer getHour();

    Long getCnt();

    BigDecimal getTotal();
}
