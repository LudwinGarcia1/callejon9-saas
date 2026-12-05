package com.callejon9.marketing.web.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreateCouponRequest(
        @NotBlank @Size(max = 40) @Pattern(regexp = "^[A-Za-z0-9_-]+$", message = "El código solo admite letras, números, guion y guion bajo") String code,
        @Size(max = 200) String description,
        @NotBlank @Pattern(regexp = "^(PERCENT|FIXED)$", message = "discountType debe ser PERCENT o FIXED") String discountType,
        @NotNull @DecimalMin("0.01") BigDecimal discountValue,
        @DecimalMin("0.00") BigDecimal minOrderAmount,
        @Min(1) Integer maxUses,
        @Pattern(regexp = "^(|\\d{4}-\\d{2}-\\d{2})$", message = "validFrom debe usar formato YYYY-MM-DD") String validFrom,
        @Pattern(regexp = "^(|\\d{4}-\\d{2}-\\d{2})$", message = "validUntil debe usar formato YYYY-MM-DD") String validUntil) {
}
