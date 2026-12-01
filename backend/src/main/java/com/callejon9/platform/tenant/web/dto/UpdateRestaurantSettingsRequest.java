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
        @Pattern(regexp = "^(serif|grotesk|sans|playfair|outfit|cinzel)$", message = "displayFont debe ser 'serif', 'grotesk', 'sans', 'playfair', 'outfit' o 'cinzel'") String displayFont,
        @Pattern(regexp = "^(grid|editorial|bistro)$", message = "menuLayout debe ser 'grid', 'editorial' o 'bistro'") String menuLayout,
        @Pattern(regexp = "^(organic|classic|sharp)$", message = "cornerRadius debe ser 'organic', 'classic' o 'sharp'") String cornerRadius,
        @Pattern(regexp = "^(neutral|warm_paper|obsidian)$", message = "surfaceMood debe ser 'neutral', 'warm_paper' u 'obsidian'") String surfaceMood,
        @Size(max = 200) String slogan,
        @Size(max = 2_000_000, message = "logoUrl no puede exceder 2MB") String logoUrl,
        @Size(max = 2_000_000, message = "bannerUrl no puede exceder 2MB") String bannerUrl,
        @Size(max = 1000) String ticketFooterMessage,
        @Size(max = 128) String wifiSsid,
        @Size(max = 128) String wifiPassword,
        @Size(max = 64) String taxId,
        @Size(max = 255) String promoBannerText,
        @Size(max = 128) String instagramHandle,
        @Size(max = 64) String whatsappNumber,
        @Size(max = 1200) String storyText,
        @Size(max = 255) String openingHours,
        @Size(max = 255) String address,
        @Size(max = 500) String googleMapsUrl,
        @Size(max = 64) String phoneNumber) {

    public UpdateRestaurantSettingsRequest(String timezone) {
        this(timezone, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
    }
}
