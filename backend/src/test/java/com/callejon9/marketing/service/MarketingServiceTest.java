package com.callejon9.marketing.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.callejon9.marketing.domain.CouponDiscountType;
import com.callejon9.marketing.domain.LoyaltyMember;
import com.callejon9.marketing.domain.TenantCoupon;
import com.callejon9.marketing.web.dto.CouponValidationResponse;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.shared.error.BusinessRuleException;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionTemplate;

@DisplayName("MarketingService (Cupones y Lealtad)")
class MarketingServiceTest {

    private TenantRepository tenantRepository;
    private MarketingService service;
    private Tenant tenant;
    private UUID tenantId;

    @BeforeEach
    void setUp() {
        tenantRepository = mock(TenantRepository.class);
        TransactionTemplate tx = mock(TransactionTemplate.class);
        service = new MarketingService(tenantRepository, tx);
        tenantId = UUID.randomUUID();

        tenant = Tenant.builder()
                .name("Mis Papas")
                .slug("mispapas")
                .timezone("America/Mexico_City")
                .active(true)
                .loyaltyEnabled(true)
                .loyaltyStampsTarget(3)
                .loyaltyRewardTitle("Papas grandes gratis")
                .loyaltyMinSpend(new BigDecimal("100.00"))
                .coupons(List.of())
                .loyaltyMembers(List.of())
                .build();

        when(tenantRepository.findByIdForUpdate(tenantId)).thenReturn(Optional.of(tenant));
        when(tenantRepository.save(any(Tenant.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    @DisplayName("Calcula descuento porcentual y fijo, respetando mínimo y tope de subtotal")
    void evaluateCouponPercentAndFixed() {
        TenantCoupon pct = new TenantCoupon(
                "c1", "BIENVENIDO15", "15% OFF", CouponDiscountType.PERCENT,
                new BigDecimal("15.00"), new BigDecimal("100.00"), 10, 0,
                null, null, true, Instant.now());
        TenantCoupon fixed = new TenantCoupon(
                "c2", "MENOS250", "$250 OFF", CouponDiscountType.FIXED,
                new BigDecimal("250.00"), BigDecimal.ZERO, null, 0,
                null, null, true, Instant.now());
        tenant.setCoupons(List.of(pct, fixed));

        CouponValidationResponse okPct = service.evaluateCoupon(tenant, " bienvenido15 ", new BigDecimal("200.00"));
        assertThat(okPct.valid()).isTrue();
        assertThat(okPct.discountAmount()).isEqualByComparingTo("30.00");
        assertThat(okPct.finalSubtotal()).isEqualByComparingTo("170.00");

        CouponValidationResponse cappedFixed = service.evaluateCoupon(tenant, "MENOS250", new BigDecimal("180.00"));
        assertThat(cappedFixed.valid()).isTrue();
        assertThat(cappedFixed.discountAmount()).isEqualByComparingTo("180.00");
        assertThat(cappedFixed.finalSubtotal()).isEqualByComparingTo("0.00");
    }

    @Test
    @DisplayName("Rechaza cupones pausados, vencidos, con mínimo no alcanzado o límite agotado")
    void rejectInvalidCoupons() {
        String yesterday = LocalDate.now().minusDays(2).toString();
        tenant.setCoupons(List.of(
                new TenantCoupon("c1", "PAUSA", null, CouponDiscountType.PERCENT,
                        new BigDecimal("10"), BigDecimal.ZERO, null, 0, null, null, false, Instant.now()),
                new TenantCoupon("c2", "VENCIDO", null, CouponDiscountType.FIXED,
                        new BigDecimal("20"), BigDecimal.ZERO, null, 0, null, yesterday, true, Instant.now()),
                new TenantCoupon("c3", "MINIMO", null, CouponDiscountType.FIXED,
                        new BigDecimal("20"), new BigDecimal("300.00"), null, 0, null, null, true, Instant.now()),
                new TenantCoupon("c4", "AGOTADO", null, CouponDiscountType.PERCENT,
                        new BigDecimal("10"), BigDecimal.ZERO, 5, 5, null, null, true, Instant.now())));

        assertThat(service.evaluateCoupon(tenant, "PAUSA", new BigDecimal("200")).valid()).isFalse();
        assertThat(service.evaluateCoupon(tenant, "VENCIDO", new BigDecimal("200")).valid()).isFalse();
        assertThat(service.evaluateCoupon(tenant, "MINIMO", new BigDecimal("200")).valid()).isFalse();
        assertThat(service.evaluateCoupon(tenant, "AGOTADO", new BigDecimal("200")).valid()).isFalse();
    }

    @Test
    @DisplayName("consumeCoupon incrementa usedCount de forma atómica")
    void consumeCouponIncrementsUsedCount() {
        tenant.setCoupons(List.of(new TenantCoupon(
                "c1", "PROMO10", "10% OFF", CouponDiscountType.PERCENT,
                new BigDecimal("10.00"), BigDecimal.ZERO, 2, 0, null, null, true, Instant.now())));

        MarketingService.AppliedCoupon applied = service.consumeCoupon(tenantId, "promo10", new BigDecimal("300.00"));
        assertThat(applied.code()).isEqualTo("PROMO10");
        assertThat(applied.discountAmount()).isEqualByComparingTo("30.00");
        assertThat(tenant.getCoupons().getFirst().usedCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("Lealtad: acumula sellos, convierte en premio al completar meta y permite canje")
    void loyaltyEarnStampRolloverAndRedeem() {
        // Consumo debajo del mínimo ($100) no acredita sello
        assertThat(service.earnStamp(tenantId, "55-1234-5678", "Ana", new BigDecimal("50.00"))).isNull();

        // 3 visitas de $150 completan la meta de 3 sellos -> 0 sellos + 1 premio disponible
        LoyaltyMember m1 = service.earnStamp(tenantId, "55-1234-5678", "Ana", new BigDecimal("150.00"));
        assertThat(m1.stamps()).isEqualTo(1);
        assertThat(m1.rewardsAvailable()).isZero();

        LoyaltyMember m2 = service.earnStamp(tenantId, "5512345678", "Ana", new BigDecimal("150.00"));
        assertThat(m2.stamps()).isEqualTo(2);
        assertThat(m2.rewardsAvailable()).isZero();

        LoyaltyMember m3 = service.earnStamp(tenantId, "+52 55 1234 5678".substring(4), "Ana", new BigDecimal("150.00"));
        assertThat(m3.stamps()).isZero();
        assertThat(m3.rewardsAvailable()).isEqualTo(1);
        assertThat(m3.totalVisits()).isEqualTo(3);

        // Canje de premio
        LoyaltyMember redeemed = service.redeemReward(tenantId, "5512345678");
        assertThat(redeemed.rewardsAvailable()).isZero();
        assertThat(redeemed.rewardsRedeemed()).isEqualTo(1);

        // Segundo canje sin premios disponibles falla
        assertThatThrownBy(() -> service.redeemReward(tenantId, "5512345678"))
                .isInstanceOf(BusinessRuleException.class);
    }
}
