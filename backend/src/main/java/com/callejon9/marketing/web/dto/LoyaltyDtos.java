package com.callejon9.marketing.web.dto;

import com.callejon9.marketing.domain.LoyaltyMember;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public final class LoyaltyDtos {
    private LoyaltyDtos() {}

    public record EnrollRequest(
            @NotBlank @Size(max = 40) String customerPhone,
            @NotBlank @Size(max = 120) String customerName,
            @Size(max = 160) String customerEmail) {}

    public record StampRequest(
            @NotBlank @Size(max = 40) String customerPhone,
            @Size(max = 120) String customerName,
            @DecimalMin("0.00") BigDecimal amountSpent) {}

    public record RedeemRequest(
            @NotBlank @Size(max = 40) String customerPhone) {}

    public record ToggleCouponRequest(boolean active) {}

    public record CardResponse(
            boolean enabled,
            int stampsTarget,
            String rewardTitle,
            BigDecimal minSpend,
            LoyaltyMember member) {}
}
