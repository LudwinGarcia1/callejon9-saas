package com.callejon9.marketing.web.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record ValidateCouponRequest(
        @NotBlank @Size(max = 40) String code,
        @NotNull @DecimalMin("0.00") BigDecimal subtotal) {
}
