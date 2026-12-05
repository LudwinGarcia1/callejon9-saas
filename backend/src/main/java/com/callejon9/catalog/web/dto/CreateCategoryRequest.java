package com.callejon9.catalog.web.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateCategoryRequest(
        @NotBlank @Size(max = 120) String name,
        @Min(0) Integer sortOrder,
        @Pattern(regexp = "^(|([01]\\d|2[0-3]):[0-5]\\d)$", message = "availableFrom debe tener formato HH:mm") String availableFrom,
        @Pattern(regexp = "^(|([01]\\d|2[0-3]):[0-5]\\d)$", message = "availableUntil debe tener formato HH:mm") String availableUntil,
        @Size(max = 120) String nameEn,
        @Pattern(regexp = "^(|KITCHEN|BAR|DESSERTS|GRILL)$", message = "prepStation debe ser KITCHEN, BAR, DESSERTS o GRILL") String prepStation) {

    public int sortOrderOrDefault() {
        return sortOrder == null ? 0 : sortOrder;
    }
}
