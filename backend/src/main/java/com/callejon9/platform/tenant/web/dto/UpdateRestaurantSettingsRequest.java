package com.callejon9.platform.tenant.web.dto;

import com.callejon9.shared.time.RestaurantTimeZone;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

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
        @Size(max = 64) String phoneNumber,
        @Min(1) @Max(120) Integer kitchenWarningMinutes,
        @Min(2) @Max(240) Integer kitchenCriticalMinutes,
        Boolean kitchenSoundEnabled,
        Boolean waiterSoundEnabled,
        @Size(max = 500) String googleReviewsUrl,
        @Pattern(regexp = "^(MXN|USD|COP|EUR)$", message = "currencyCode debe ser 'MXN', 'USD', 'COP' o 'EUR'") String currencyCode,
        @Size(max = 64) String tipPresets,
        @Pattern(
                regexp = "^(|NONE|NAVIDAD|SAN_VALENTIN|DIA_DE_MUERTOS|HALLOWEEN|FIESTAS_PATRIAS)$",
                message = "seasonalTheme no es un tema estacional reconocido") String seasonalTheme,
        Boolean pickupEnabled,
        Boolean deliveryEnabled,
        @DecimalMin("0.00") BigDecimal deliveryFee,
        Boolean bilingualMenuEnabled,
        Boolean autoDeductInventory,
        Boolean reservationsEnabled) {

    public UpdateRestaurantSettingsRequest(String timezone) {
        this(timezone, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
    }

    public UpdateRestaurantSettingsRequest(
            String timezone, Integer brandHue, Double brandChroma, Integer brandHueDark, Double brandChromaDark,
            String themeMode, String displayFont, String menuLayout, String cornerRadius, String surfaceMood,
            String slogan, String logoUrl, String bannerUrl, String ticketFooterMessage, String wifiSsid,
            String wifiPassword, String taxId, String promoBannerText, String instagramHandle, String whatsappNumber,
            String storyText, String openingHours, String address, String googleMapsUrl, String phoneNumber,
            Integer kitchenWarningMinutes, Integer kitchenCriticalMinutes, Boolean kitchenSoundEnabled,
            Boolean waiterSoundEnabled, String googleReviewsUrl, String currencyCode, String tipPresets,
            String seasonalTheme, Boolean pickupEnabled, Boolean deliveryEnabled, BigDecimal deliveryFee,
            Boolean bilingualMenuEnabled) {
        this(timezone, brandHue, brandChroma, brandHueDark, brandChromaDark, themeMode, displayFont, menuLayout,
                cornerRadius, surfaceMood, slogan, logoUrl, bannerUrl, ticketFooterMessage, wifiSsid, wifiPassword,
                taxId, promoBannerText, instagramHandle, whatsappNumber, storyText, openingHours, address,
                googleMapsUrl, phoneNumber, kitchenWarningMinutes, kitchenCriticalMinutes, kitchenSoundEnabled,
                waiterSoundEnabled, googleReviewsUrl, currencyCode, tipPresets, seasonalTheme, pickupEnabled,
                deliveryEnabled, deliveryFee, bilingualMenuEnabled, null, null);
    }
}
