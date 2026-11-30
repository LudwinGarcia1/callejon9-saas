package com.callejon9.platform.admin.web.dto;

import com.callejon9.platform.admin.service.PlatformPlanService.PlanCommand;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreatePlanRequest(
        @NotBlank
        @Pattern(regexp = "^[A-Z][A-Z0-9_]{1,39}$",
                 message = "Usa mayusculas, numeros y guion bajo; empieza con letra y de 2 a 40 caracteres.")
        String code,
        @NotBlank @Size(max = 120) String name,
        @NotNull @DecimalMin("0.00") @Digits(integer = 8, fraction = 2) BigDecimal priceMonthly,
        @NotNull @Min(1) @Max(10000) Integer maxUsers,
        @NotNull @Min(1) @Max(10000) Integer maxTables) {

    public PlanCommand toCommand() {
        return new PlanCommand(name, priceMonthly, maxUsers, maxTables);
    }
}
