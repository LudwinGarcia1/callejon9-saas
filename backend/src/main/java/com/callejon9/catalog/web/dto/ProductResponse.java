package com.callejon9.catalog.web.dto;

import com.callejon9.catalog.domain.Product;
import java.math.BigDecimal;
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
        boolean isNew) {

    public static ProductResponse from(Product product) {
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
                product.isNewItem());
    }
}
