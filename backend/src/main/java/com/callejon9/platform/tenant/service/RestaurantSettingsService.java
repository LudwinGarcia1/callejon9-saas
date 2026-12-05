package com.callejon9.platform.tenant.service;

import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.platform.tenant.web.dto.UpdateRestaurantSettingsRequest;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import com.callejon9.tenancy.TenantContext;
import java.util.TreeSet;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Configuracion del restaurante activo. El tenant sale siempre de
 * {@link TenantContext} -- es decir, de la cookie firmada --, nunca de la
 * peticion: no hay forma de nombrar la configuracion de otro restaurante.
 * {@code tenants} no tiene RLS, asi que esa es la unica barrera y no se
 * acepta un id en la ruta ni en el cuerpo.
 */
@Service
public class RestaurantSettingsService {

    private final TenantRepository tenantRepository;

    public RestaurantSettingsService(TenantRepository tenantRepository) {
        this.tenantRepository = tenantRepository;
    }

    @Transactional(readOnly = true)
    public Tenant current() {
        return tenantRepository.findById(TenantContext.require())
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante no existe."));
    }

    /**
     * Cambia la zona en la que se cortan los dias. Los instantes guardados no
     * se tocan: siguen en UTC y el historial se reinterpreta con la zona
     * nueva en la siguiente consulta.
     */
    @Transactional
    public Tenant updateTimezone(String timezone) {
        return update(new UpdateRestaurantSettingsRequest(timezone));
    }

    /**
     * Actualiza la configuracion y/o decisiones de identidad visual del restaurante.
     */
    @Transactional
    public Tenant update(UpdateRestaurantSettingsRequest request) {
        Tenant tenant = tenantRepository.findByIdForUpdate(TenantContext.require())
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante no existe."));

        if (request.timezone() != null && !request.timezone().isBlank()) {
            tenant.setTimezone(request.timezone());
        }
        if (request.brandHue() != null) {
            tenant.setBrandHue(request.brandHue());
        }
        if (request.brandChroma() != null) {
            tenant.setBrandChroma(request.brandChroma());
        }
        if (request.brandHueDark() != null) {
            tenant.setBrandHueDark(request.brandHueDark());
        }
        if (request.brandChromaDark() != null) {
            tenant.setBrandChromaDark(request.brandChromaDark());
        }
        if (request.themeMode() != null && !request.themeMode().isBlank()) {
            tenant.setThemeMode(request.themeMode());
        }
        if (request.displayFont() != null && !request.displayFont().isBlank()) {
            tenant.setDisplayFont(request.displayFont());
        }
        if (request.menuLayout() != null && !request.menuLayout().isBlank()) {
            tenant.setMenuLayout(request.menuLayout());
        }
        if (request.cornerRadius() != null && !request.cornerRadius().isBlank()) {
            tenant.setCornerRadius(request.cornerRadius());
        }
        if (request.surfaceMood() != null && !request.surfaceMood().isBlank()) {
            tenant.setSurfaceMood(request.surfaceMood());
        }
        if (request.slogan() != null) {
            tenant.setSlogan(request.slogan().isBlank() ? null : request.slogan().trim());
        }
        if (request.logoUrl() != null) {
            tenant.setLogoUrl(request.logoUrl().isBlank() ? null : request.logoUrl().trim());
        }
        if (request.bannerUrl() != null) {
            tenant.setBannerUrl(request.bannerUrl().isBlank() ? null : request.bannerUrl().trim());
        }
        if (request.ticketFooterMessage() != null) {
            tenant.setTicketFooterMessage(request.ticketFooterMessage().isBlank() ? null : request.ticketFooterMessage().trim());
        }
        if (request.wifiSsid() != null) {
            tenant.setWifiSsid(request.wifiSsid().isBlank() ? null : request.wifiSsid().trim());
        }
        if (request.wifiPassword() != null) {
            tenant.setWifiPassword(request.wifiPassword().isBlank() ? null : request.wifiPassword().trim());
        }
        if (request.taxId() != null) {
            tenant.setTaxId(request.taxId().isBlank() ? null : request.taxId().trim());
        }
        if (request.promoBannerText() != null) {
            tenant.setPromoBannerText(request.promoBannerText().isBlank() ? null : request.promoBannerText().trim());
        }
        if (request.instagramHandle() != null) {
            tenant.setInstagramHandle(request.instagramHandle().isBlank() ? null : request.instagramHandle().trim());
        }
        if (request.whatsappNumber() != null) {
            tenant.setWhatsappNumber(request.whatsappNumber().isBlank() ? null : request.whatsappNumber().trim());
        }
        if (request.storyText() != null) {
            tenant.setStoryText(request.storyText().isBlank() ? null : request.storyText().trim());
        }
        if (request.openingHours() != null) {
            tenant.setOpeningHours(request.openingHours().isBlank() ? null : request.openingHours().trim());
        }
        if (request.address() != null) {
            tenant.setAddress(request.address().isBlank() ? null : request.address().trim());
        }
        if (request.googleMapsUrl() != null) {
            tenant.setGoogleMapsUrl(request.googleMapsUrl().isBlank() ? null : request.googleMapsUrl().trim());
        }
        if (request.phoneNumber() != null) {
            tenant.setPhoneNumber(request.phoneNumber().isBlank() ? null : request.phoneNumber().trim());
        }
        if (request.kitchenWarningMinutes() != null || request.kitchenCriticalMinutes() != null) {
            int warning = request.kitchenWarningMinutes() != null
                    ? request.kitchenWarningMinutes()
                    : tenant.getKitchenWarningMinutes();
            int critical = request.kitchenCriticalMinutes() != null
                    ? request.kitchenCriticalMinutes()
                    : tenant.getKitchenCriticalMinutes();
            if (critical <= warning) {
                throw new BusinessRuleException(
                        "El umbral crítico de cocina debe ser mayor que el umbral de alerta amarilla.");
            }
            tenant.setKitchenWarningMinutes(warning);
            tenant.setKitchenCriticalMinutes(critical);
        }
        if (request.kitchenSoundEnabled() != null) {
            tenant.setKitchenSoundEnabled(request.kitchenSoundEnabled());
        }
        if (request.waiterSoundEnabled() != null) {
            tenant.setWaiterSoundEnabled(request.waiterSoundEnabled());
        }
        if (request.googleReviewsUrl() != null) {
            tenant.setGoogleReviewsUrl(request.googleReviewsUrl().isBlank() ? null : request.googleReviewsUrl().trim());
        }
        if (request.currencyCode() != null && !request.currencyCode().isBlank()) {
            tenant.setCurrencyCode(request.currencyCode().trim().toUpperCase());
        }
        if (request.tipPresets() != null) {
            tenant.setTipPresets(normalizeTipPresets(request.tipPresets()));
        }
        if (request.seasonalTheme() != null) {
            String trimmed = request.seasonalTheme().trim();
            tenant.setSeasonalTheme(trimmed.isEmpty() || "NONE".equalsIgnoreCase(trimmed) ? null : trimmed.toUpperCase());
        }
        if (request.pickupEnabled() != null) {
            tenant.setPickupEnabled(request.pickupEnabled());
        }
        if (request.deliveryEnabled() != null) {
            tenant.setDeliveryEnabled(request.deliveryEnabled());
        }
        if (request.deliveryFee() != null) {
            if (request.deliveryFee().compareTo(java.math.BigDecimal.ZERO) < 0) {
                throw new BusinessRuleException("El costo de envío no puede ser negativo.");
            }
            tenant.setDeliveryFee(request.deliveryFee().setScale(2, java.math.RoundingMode.HALF_UP));
        }
        if (request.bilingualMenuEnabled() != null) {
            tenant.setBilingualMenuEnabled(request.bilingualMenuEnabled());
        }
        if (request.autoDeductInventory() != null) {
            tenant.setAutoDeductInventory(request.autoDeductInventory());
        }
        if (request.reservationsEnabled() != null) {
            tenant.setReservationsEnabled(request.reservationsEnabled());
        }

        return tenantRepository.saveAndFlush(tenant);
    }

    private String normalizeTipPresets(String raw) {
        if (raw.isBlank()) {
            return Tenant.DEFAULT_TIP_PRESETS;
        }
        TreeSet<Integer> parsed = new TreeSet<>();
        for (String token : raw.split(",")) {
            String trimmed = token.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            try {
                int value = Integer.parseInt(trimmed);
                if (value < 1 || value > 50) {
                    throw new BusinessRuleException("Cada porcentaje de propina sugerida debe estar entre 1% y 50%.");
                }
                parsed.add(value);
            } catch (NumberFormatException ex) {
                throw new BusinessRuleException("Los porcentajes de propina deben ser números enteros separados por coma (ej. 10,15,20).");
            }
        }
        if (parsed.isEmpty() || parsed.size() > 4) {
            throw new BusinessRuleException("Configura entre 1 y 4 porcentajes de propina sugerida.");
        }
        return parsed.stream().map(String::valueOf).collect(Collectors.joining(","));
    }
}
