package com.callejon9.payment.web.dto;

import com.callejon9.sale.web.dto.SplitItemSelection;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import java.math.BigDecimal;
import java.util.List;

public record CreatePreferenceRequest(
        @DecimalMin(value = "0.0", message = "La propina no puede ser negativa")
        @DecimalMax(value = "100.0", message = "La propina no puede exceder el 100%")
        BigDecimal tipPercent,
        @Valid List<SplitItemSelection> items
) {
    public CreatePreferenceRequest {
        if (tipPercent == null) {
            tipPercent = BigDecimal.ZERO;
        }
    }

    public CreatePreferenceRequest(BigDecimal tipPercent) {
        this(tipPercent, null);
    }
}
