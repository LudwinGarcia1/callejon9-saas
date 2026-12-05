package com.callejon9.platform.tenant.service;

import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.platform.tenant.web.dto.UpdateRestaurantSettingsRequest;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.tenancy.TenantContext;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("UT · RestaurantSettingsService")
class RestaurantSettingsServiceTest {

    private static final UUID TENANT_ID = UUID.randomUUID();

    @Mock
    private TenantRepository tenantRepository;

    @InjectMocks
    private RestaurantSettingsService service;

    @BeforeEach
    void setUp() {
        TenantContext.set(TENANT_ID);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private Tenant baseTenant() {
        Tenant tenant = Tenant.builder()
                .name("Asador Norte")
                .slug("asador-norte")
                .active(true)
                .brandHue(14)
                .brandChroma(0.16)
                .displayFont("playfair")
                .slogan("Brasas de autor")
                .build();
        tenant.setId(TENANT_ID);
        return tenant;
    }

    @Test
    @DisplayName("guarda reglas KDS, alertas sonoras, Google Reviews, moneda y propinas normalizadas")
    void updatesOperationalRulesCurrencyTipsAndReviews() {
        Tenant tenant = baseTenant();
        when(tenantRepository.findByIdForUpdate(TENANT_ID)).thenReturn(Optional.of(tenant));
        when(tenantRepository.saveAndFlush(any(Tenant.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateRestaurantSettingsRequest request = new UpdateRestaurantSettingsRequest(
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null,
                5, 10, false, true,
                "https://g.page/r/asador-norte/review",
                "EUR",
                "15, 5, 10",
                null,
                true, true, new java.math.BigDecimal("35.00"), true);

        Tenant updated = service.update(request);

        assertThat(updated.getKitchenWarningMinutes()).isEqualTo(5);
        assertThat(updated.getKitchenCriticalMinutes()).isEqualTo(10);
        assertThat(updated.isKitchenSoundEnabled()).isFalse();
        assertThat(updated.isWaiterSoundEnabled()).isTrue();
        assertThat(updated.getGoogleReviewsUrl()).isEqualTo("https://g.page/r/asador-norte/review");
        assertThat(updated.getCurrencyCode()).isEqualTo("EUR");
        assertThat(updated.getTipPresets()).isEqualTo("5,10,15");
    }

    @Test
    @DisplayName("rechaza umbrales KDS donde el critico no supera al amarillo")
    void rejectsInvalidKitchenThresholds() {
        Tenant tenant = baseTenant();
        when(tenantRepository.findByIdForUpdate(TENANT_ID)).thenReturn(Optional.of(tenant));

        UpdateRestaurantSettingsRequest request = new UpdateRestaurantSettingsRequest(
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null,
                20, 15, null, null, null, null, null, null, null, null, null, null);

        assertThatThrownBy(() -> service.update(request))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("umbral crítico");
    }

    @Test
    @DisplayName("activar y restaurar un tema estacional en 1 clic conserva intacta la marca guardada")
    void seasonalThemeActivatesAndRestoresWithoutTouchingSavedBrand() {
        Tenant tenant = baseTenant();
        when(tenantRepository.findByIdForUpdate(TENANT_ID)).thenReturn(Optional.of(tenant));
        when(tenantRepository.saveAndFlush(any(Tenant.class))).thenAnswer(inv -> inv.getArgument(0));

        UpdateRestaurantSettingsRequest activate = new UpdateRestaurantSettingsRequest(
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null,
                null, null, null, null, null, null, null, "DIA_DE_MUERTOS", null, null, null, null);

        Tenant withSeason = service.update(activate);
        assertThat(withSeason.getSeasonalTheme()).isEqualTo("DIA_DE_MUERTOS");
        assertThat(withSeason.getBrandHue()).isEqualTo(14);
        assertThat(withSeason.getDisplayFont()).isEqualTo("playfair");
        assertThat(withSeason.getSlogan()).isEqualTo("Brasas de autor");

        UpdateRestaurantSettingsRequest restore = new UpdateRestaurantSettingsRequest(
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null,
                null, null, null, null, null,
                null, null, null, null, null, null, null, "NONE", null, null, null, null);

        Tenant restored = service.update(restore);
        assertThat(restored.getSeasonalTheme()).isNull();
        assertThat(restored.getBrandHue()).isEqualTo(14);
        assertThat(restored.getDisplayFont()).isEqualTo("playfair");
    }
}
