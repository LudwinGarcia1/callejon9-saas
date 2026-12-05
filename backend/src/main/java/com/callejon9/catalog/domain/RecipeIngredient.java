package com.callejon9.catalog.domain;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * Ingrediente de receta (escandallo) ligado a un insumo de inventario.
 * La cantidad se expresa en la misma unidad del insumo (ej. 0.150 kg, 1 pz, 0.25 L).
 */
public record RecipeIngredient(
        UUID inventoryItemId,
        BigDecimal quantity) {
}
