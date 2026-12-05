package com.callejon9.order.web.dto;

import com.callejon9.platform.tenant.domain.Tenant;

/**
 * Identidad publica ligera del restaurante para experiencias white-label
 * como el acceso privado del equipo (/login?r=slug).
 */
public record PublicBrandingResponse(
        String restaurantName,
        String slug,
        int brandHue,
        double brandChroma,
        int brandHueDark,
        double brandChromaDark,
        String themeMode,
        String displayFont,
        String cornerRadius,
        String surfaceMood,
        String slogan,
        String logoUrl,
        String bannerUrl,
        String seasonalTheme) {

    public static PublicBrandingResponse from(Tenant tenant) {
        return new PublicBrandingResponse(
                tenant.getName(),
                tenant.getSlug(),
                tenant.getBrandHue(),
                tenant.getBrandChroma(),
                tenant.getBrandHueDark(),
                tenant.getBrandChromaDark(),
                tenant.getThemeMode(),
                tenant.getDisplayFont(),
                tenant.getCornerRadius(),
                tenant.getSurfaceMood(),
                tenant.getSlogan(),
                tenant.getLogoUrl(),
                tenant.getBannerUrl(),
                tenant.getSeasonalTheme());
    }
}
