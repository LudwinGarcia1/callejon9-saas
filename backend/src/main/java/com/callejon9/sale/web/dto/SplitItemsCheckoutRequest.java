package com.callejon9.sale.web.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

/** Peticion de Caja para cobrar un subconjunto de platillos de una orden abierta. */
public record SplitItemsCheckoutRequest(
        @NotEmpty @Valid List<SplitItemSelection> items,
        @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal tipPercent,
        @NotEmpty @Valid List<PaymentRequest> payments,
        @Size(max = 40) String couponCode,
        @Size(max = 40) String loyaltyPhone) {

    public SplitItemsCheckoutRequest(
            List<SplitItemSelection> items,
            BigDecimal tipPercent,
            List<PaymentRequest> payments) {
        this(items, tipPercent, payments, null, null);
    }
}
