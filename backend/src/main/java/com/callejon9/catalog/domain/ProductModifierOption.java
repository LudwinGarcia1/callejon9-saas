package com.callejon9.catalog.domain;

import java.math.BigDecimal;

/** Opcion individual dentro de un grupo de modificadores/extras de un platillo. */
public record ProductModifierOption(
        String id,
        String name,
        String nameEn,
        BigDecimal priceDelta) {
}
