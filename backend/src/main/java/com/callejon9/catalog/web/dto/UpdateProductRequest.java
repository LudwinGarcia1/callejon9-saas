package com.callejon9.catalog.web.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;

public record UpdateProductRequest(
        @NotBlank @Size(max = 160) String name,
        String description,
        @NotNull @DecimalMin(value = "0.00") BigDecimal price,
        UUID categoryId,
        /** Marca «Vegetariano». Sin valor, se conserva la marca actual: la app movil todavia no las envia. */
        Boolean vegetarian,
        /** Marca «Picante». Sin valor, se conserva la marca actual: la app movil todavia no las envia. */
        Boolean spicy) {
}
