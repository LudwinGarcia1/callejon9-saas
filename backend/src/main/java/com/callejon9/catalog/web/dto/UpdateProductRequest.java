package com.callejon9.catalog.web.dto;

import com.callejon9.catalog.domain.ProductModifierGroup;
import com.callejon9.catalog.domain.RecipeIngredient;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record UpdateProductRequest(
        @NotBlank @Size(max = 160) String name,
        String description,
        @NotNull @DecimalMin(value = "0.00") BigDecimal price,
        UUID categoryId,
        @Size(max = 1_500_000) String imageUrl,
        @DecimalMin(value = "0.00") BigDecimal originalPrice,
        Boolean featured,
        Boolean spicy,
        Boolean vegetarian,
        Boolean glutenFree,
        Boolean isNew,
        List<ProductModifierGroup> modifierGroups,
        @Size(max = 160) String nameEn,
        String descriptionEn,
        List<RecipeIngredient> recipeIngredients,
        Boolean autoDisableOnOutOfStock) {
}
