package com.callejon9.platform.admin.web.dto;

import com.callejon9.platform.admin.service.PlatformPlanService.PlanCommand;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** Nombre, precio y limites de un plan; el codigo va en la ruta o en {@link CreatePlanRequest}. */
public record PlanRequest(
        @NotBlank @Size(max = 120) String name,
        @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal priceMonthly,
        @NotNull @Min(1) @Max(10000) Integer maxUsers,
        @NotNull @Min(1) @Max(10000) Integer maxTables) {

    public PlanCommand toCommand() {
        return new PlanCommand(name, priceMonthly, maxUsers, maxTables);
    }
}
