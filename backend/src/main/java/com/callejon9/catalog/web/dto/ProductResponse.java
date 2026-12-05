package com.callejon9.catalog.web.dto;

import com.callejon9.catalog.domain.Product;
import com.callejon9.catalog.domain.ProductModifierGroup;
import com.callejon9.catalog.service.RecipeService.RecipeEvaluation;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record ProductResponse(
        UUID id,
        String name,
        String description,
        BigDecimal price,
        UUID categoryId,
        boolean active,
        String imageUrl,
        BigDecimal originalPrice,
        boolean featured,
        boolean spicy,
        boolean vegetarian,
        boolean glutenFree,
        boolean isNew,
        List<ProductModifierGroup> modifierGroups,
        String nameEn,
        String descriptionEn,
        List<RecipeIngredientView> recipeIngredients,
        BigDecimal recipeCost,
        BigDecimal grossMarginPercent,
        boolean autoDisableOnOutOfStock,
        boolean soldOut) {

    public static ProductResponse from(Product product) {
        return from(product, RecipeEvaluation.EMPTY);
    }

    public static ProductResponse from(Product product, RecipeEvaluation eval) {
        RecipeEvaluation safe = eval != null ? eval : RecipeEvaluation.EMPTY;
        return new ProductResponse(
                product.getId(),
                product.getName(),
                product.getDescription(),
                product.getPrice(),
                product.getCategoryId(),
                product.isActive(),
                product.getImageUrl(),
                product.getOriginalPrice(),
                product.isFeatured(),
                product.isSpicy(),
                product.isVegetarian(),
                product.isGlutenFree(),
                product.isNewItem(),
                product.getModifierGroups() != null ? product.getModifierGroups() : List.of(),
                product.getNameEn(),
                product.getDescriptionEn(),
                safe.ingredients(),
                safe.recipeCost(),
                safe.grossMarginPercent(),
                product.isAutoDisableOnOutOfStock(),
                safe.soldOut());
    }
}
