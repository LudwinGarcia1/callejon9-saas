package com.callejon9.catalog.domain;

import java.util.List;

/** Grupo de modificadores o extras configurables por platillo (ej. Término de carne, Extras). */
public record ProductModifierGroup(
        String id,
        String name,
        String nameEn,
        boolean required,
        boolean multiSelect,
        Integer maxSelect,
        List<ProductModifierOption> options) {
}
