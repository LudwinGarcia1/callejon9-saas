package com.callejon9.auth.web.dto;

import java.math.BigDecimal;
import java.util.UUID;

/** Identidad del usuario autenticado y de su restaurante, resuelta a partir de la cookie httpOnly. */
public record MeResponse(
        UUID userId,
        String fullName,
        String role,
        UUID tenantId,
        String slug,
        String restaurantName,
        /** ID IANA del restaurante, para que el cliente muestre fechas en su hora local (CAL-19). */
        String timezone,
        int brandHue,
        double brandChroma,
        int brandHueDark,
        double brandChromaDark,
        String themeMode,
        String displayFont,
        String menuLayout,
        String cornerRadius,
        String surfaceMood,
        String slogan,
        String logoUrl,
        String bannerUrl,
        String ticketFooterMessage,
        String wifiSsid,
        String wifiPassword,
        String taxId,
        String promoBannerText,
        String instagramHandle,
        String whatsappNumber,
        int kitchenWarningMinutes,
        int kitchenCriticalMinutes,
        boolean kitchenSoundEnabled,
        boolean waiterSoundEnabled,
        String googleReviewsUrl,
        String currencyCode,
        String tipPresets,
        String seasonalTheme,
        boolean pickupEnabled,
        boolean deliveryEnabled,
        BigDecimal deliveryFee,
        boolean bilingualMenuEnabled,
        boolean autoDeductInventory,
        boolean reservationsEnabled) {
}
