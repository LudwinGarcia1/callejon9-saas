package com.callejon9.marketing.domain;

import java.math.BigDecimal;
import java.time.Instant;

/** Tarjeta de sellos digital (sin app) de un cliente frecuente dentro del restaurante. */
public record LoyaltyMember(
        String id,
        String customerPhone,
        String customerName,
        String customerEmail,
        int stamps,
        int totalVisits,
        int rewardsAvailable,
        int rewardsRedeemed,
        BigDecimal totalSpent,
        Instant lastVisitAt,
        Instant createdAt) {
}
