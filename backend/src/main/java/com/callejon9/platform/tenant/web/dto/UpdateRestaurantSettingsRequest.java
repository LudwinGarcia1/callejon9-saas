package com.callejon9.platform.tenant.web.dto;

import com.callejon9.shared.time.RestaurantTimeZone;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Peticion de actualizacion de configuracion e identidad visual del restaurante (CAL-19, CAL-180).
 * Todos los campos son opcionales: solo se actualizan los valores provistos.
 */
public record UpdateRestaurantSettingsRequest(
        @RestaurantTimeZone String timezone,
        @Min(0) @Max(360) Integer brandHue,
        @DecimalMin("0.0") @DecimalMax("0.4") Double brandChroma,
        @Min(0) @Max(360) Integer brandHueDark,
        @DecimalMin("0.0") @DecimalMax("0.4") Double brandChromaDark,
        @Pattern(regexp = "^(light|dark)$", message = "themeMode debe ser 'light' o 'dark'") String themeMode,
        @Pattern(regexp = "^(serif|grotesk|sans)$", message = "displayFont debe ser 'serif', 'grotesk' o 'sans'") String displayFont,
        @Size(max = 200) String slogan,
        @Size(max = 512) String logoUrl,
        @Size(max = 512) String bannerUrl) {

    public UpdateRestaurantSettingsRequest(String timezone) {
        this(timezone, null, null, null, null, null, null, null, null, null);
    }
}
