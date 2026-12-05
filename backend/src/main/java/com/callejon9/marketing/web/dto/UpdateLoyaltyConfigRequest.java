package com.callejon9.marketing.web.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record UpdateLoyaltyConfigRequest(
        Boolean enabled,
        @Min(2) @Max(30) Integer stampsTarget,
        @Size(max = 200) String rewardTitle,
        @DecimalMin("0.00") BigDecimal minSpend) {
}
