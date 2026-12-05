package com.callejon9.sale.web.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

/** Seleccion de una partida y cantidad especifica a liquidar en division de cuenta por platillo. */
public record SplitItemSelection(
        @NotNull UUID orderItemId,
        @Min(1) @Max(99) int quantity) {
}
