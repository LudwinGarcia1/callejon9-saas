package com.callejon9.marketing.web.dto;

import com.callejon9.platform.tenant.domain.Tenant;
import java.math.BigDecimal;

public record LoyaltyConfigResponse(
        boolean enabled,
        int stampsTarget,
        String rewardTitle,
        BigDecimal minSpend) {

    public static LoyaltyConfigResponse from(Tenant t) {
        return new LoyaltyConfigResponse(
                t.isLoyaltyEnabled(),
                Math.max(1, t.getLoyaltyStampsTarget()),
                t.getLoyaltyRewardTitle() != null ? t.getLoyaltyRewardTitle() : "Postre o bebida de cortesía",
                t.getLoyaltyMinSpend() != null ? t.getLoyaltyMinSpend() : BigDecimal.ZERO);
    }
}
