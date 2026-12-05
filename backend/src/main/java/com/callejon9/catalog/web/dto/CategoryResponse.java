package com.callejon9.catalog.web.dto;

import com.callejon9.catalog.domain.Category;
import com.callejon9.catalog.domain.PrepStation;
import java.util.UUID;

public record CategoryResponse(
        UUID id,
        String name,
        int sortOrder,
        String availableFrom,
        String availableUntil,
        String nameEn,
        String prepStation) {

    public static CategoryResponse from(Category category) {
        return new CategoryResponse(
                category.getId(),
                category.getName(),
                category.getSortOrder(),
                category.getAvailableFrom(),
                category.getAvailableUntil(),
                category.getNameEn(),
                (category.getPrepStation() != null ? category.getPrepStation() : PrepStation.KITCHEN).name());
    }
}
