package com.callejon9.marketing.web.dto;

import java.math.BigDecimal;

public record CouponValidationResponse(
        boolean valid,
        String code,
        String description,
        String discountType,
        BigDecimal discountValue,
        BigDecimal discountAmount,
        BigDecimal finalSubtotal,
        String message) {
}
