package com.callejon9.marketing.domain;

import java.math.BigDecimal;
import java.time.Instant;

/** Cupón de descuento / promoción programada aislada por tenant. */
public record TenantCoupon(
        String id,
        String code,
        String description,
        CouponDiscountType discountType,
        BigDecimal discountValue,
        BigDecimal minOrderAmount,
        Integer maxUses,
        int usedCount,
        String validFrom,
        String validUntil,
        boolean active,
        Instant createdAt) {
}
