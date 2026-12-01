package com.callejon9.order.web.dto;

import com.callejon9.catalog.web.dto.CategoryResponse;
import com.callejon9.catalog.web.dto.ProductResponse;
import java.util.List;

public record PublicCatalogResponse(
        String restaurantName,
        String slug,
        List<CategoryResponse> categories,
        List<ProductResponse> products,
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
        String promoBannerText,
        String instagramHandle,
        String whatsappNumber,
        String wifiSsid,
        String wifiPassword,
        String storyText,
        String openingHours,
        String address,
        String googleMapsUrl,
        String phoneNumber,
        List<Integer> activeTables,
        String timezone) {

    public PublicCatalogResponse(
            String restaurantName,
            String slug,
            List<CategoryResponse> categories,
            List<ProductResponse> products) {
        this(
                restaurantName,
                slug,
                categories,
                products,
                34,
                0.13,
                45,
                0.14,
                "light",
                "serif",
                "grid",
                "organic",
                "neutral",
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                List.of(),
                "America/Mexico_City");
    }
}
