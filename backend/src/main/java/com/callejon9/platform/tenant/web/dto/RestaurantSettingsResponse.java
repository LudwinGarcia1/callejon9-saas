package com.callejon9.platform.tenant.web.dto;

import com.callejon9.platform.tenant.domain.Tenant;

/** Configuracion del restaurante activo que el ADMIN puede consultar y actualizar. */
public record RestaurantSettingsResponse(
        String name,
        String slug,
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
        String storyText,
        String openingHours,
        String address,
        String googleMapsUrl,
        String phoneNumber) {

    public static RestaurantSettingsResponse from(Tenant tenant) {
        return new RestaurantSettingsResponse(
                tenant.getName(),
                tenant.getSlug(),
                tenant.getTimezone(),
                tenant.getBrandHue(),
                tenant.getBrandChroma(),
                tenant.getBrandHueDark(),
                tenant.getBrandChromaDark(),
                tenant.getThemeMode(),
                tenant.getDisplayFont(),
                tenant.getMenuLayout(),
                tenant.getCornerRadius(),
                tenant.getSurfaceMood(),
                tenant.getSlogan(),
                tenant.getLogoUrl(),
                tenant.getBannerUrl(),
                tenant.getTicketFooterMessage(),
                tenant.getWifiSsid(),
                tenant.getWifiPassword(),
                tenant.getTaxId(),
                tenant.getPromoBannerText(),
                tenant.getInstagramHandle(),
                tenant.getWhatsappNumber(),
                tenant.getStoryText(),
                tenant.getOpeningHours(),
                tenant.getAddress(),
                tenant.getGoogleMapsUrl(),
                tenant.getPhoneNumber());
    }
}
