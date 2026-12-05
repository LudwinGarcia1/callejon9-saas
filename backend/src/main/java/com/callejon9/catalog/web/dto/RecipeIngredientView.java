package com.callejon9.catalog.web.dto;

import java.math.BigDecimal;
import java.util.UUID;

/** Vista enriquecida de un ingrediente de receta con costo y stock actual. */
public record RecipeIngredientView(
        UUID inventoryItemId,
        String ingredientName,
        String unit,
        BigDecimal quantity,
        BigDecimal unitCost,
        BigDecimal lineCost,
        BigDecimal availableStock) {
}
