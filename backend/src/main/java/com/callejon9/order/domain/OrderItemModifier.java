package com.callejon9.order.domain;

import java.math.BigDecimal;

/** Fotografia inmutable de un modificador/extra seleccionado en una linea de orden. */
public record OrderItemModifier(
        String groupName,
        String optionName,
        BigDecimal priceDelta) {
}
