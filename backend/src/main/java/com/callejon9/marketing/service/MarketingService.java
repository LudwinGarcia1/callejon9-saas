package com.callejon9.marketing.service;

import com.callejon9.marketing.domain.CouponDiscountType;
import com.callejon9.marketing.domain.LoyaltyMember;
import com.callejon9.marketing.domain.TenantCoupon;
import com.callejon9.marketing.web.dto.CouponValidationResponse;
import com.callejon9.marketing.web.dto.CreateCouponRequest;
import com.callejon9.marketing.web.dto.LoyaltyConfigResponse;
import com.callejon9.marketing.web.dto.LoyaltyDtos;
import com.callejon9.marketing.web.dto.UpdateLoyaltyConfigRequest;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import com.callejon9.tenancy.TenantContext;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Motor de Retencion y Marketing:
 * - #8 Cupones de descuento y promociones programadas (validacion, calculo autoritativo y conteo de usos).
 * - #9 Programa de Lealtad / Tarjeta de Sellos Digital (acumulacion por telefono/WhatsApp y canje de premios).
 */
@Service
public class MarketingService {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final int MAX_COUPONS = 100;
    private static final int MAX_MEMBERS = 2000;

    public record AppliedCoupon(String code, BigDecimal discountAmount) {
        public static final AppliedCoupon NONE =
                new AppliedCoupon(null, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
    }

    private final TenantRepository tenantRepository;
    private final TransactionTemplate transactionTemplate;

    public MarketingService(TenantRepository tenantRepository, TransactionTemplate transactionTemplate) {
        this.tenantRepository = tenantRepository;
        this.transactionTemplate = transactionTemplate;
    }

    // -------------------------------------------------------------------------
    // CUPONES DE DESCUENTO
    // -------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public List<TenantCoupon> listCoupons() {
        Tenant tenant = requireCurrentTenant(false);
        return tenant.getCoupons() != null ? tenant.getCoupons() : List.of();
    }

    @Transactional
    public TenantCoupon createCoupon(CreateCouponRequest request) {
        Tenant tenant = requireCurrentTenant(true);
        String code = normalizeCode(request.code());
        if (code.length() < 3) {
            throw new BusinessRuleException("El código del cupón debe tener al menos 3 caracteres.");
        }

        CouponDiscountType type = CouponDiscountType.valueOf(request.discountType().trim().toUpperCase(Locale.ROOT));
        BigDecimal value = request.discountValue().setScale(2, RoundingMode.HALF_UP);
        if (type == CouponDiscountType.PERCENT && value.compareTo(HUNDRED) > 0) {
            throw new BusinessRuleException("Un cupón porcentual no puede superar el 100%.");
        }

        String validFrom = normalizeBlank(request.validFrom());
        String validUntil = normalizeBlank(request.validUntil());
        if (validFrom != null && validUntil != null && validUntil.compareTo(validFrom) < 0) {
            throw new BusinessRuleException("La fecha de fin del cupón no puede ser anterior a la fecha de inicio.");
        }

        List<TenantCoupon> coupons = new ArrayList<>(
                tenant.getCoupons() != null ? tenant.getCoupons() : List.of());
        if (coupons.stream().anyMatch(c -> c.code().equalsIgnoreCase(code))) {
            throw new BusinessRuleException("Ya existe un cupón con el código '" + code + "'.");
        }
        if (coupons.size() >= MAX_COUPONS) {
            throw new BusinessRuleException("Alcanzaste el límite de cupones registrados.");
        }

        BigDecimal minOrder = request.minOrderAmount() != null
                ? request.minOrderAmount().setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        TenantCoupon created = new TenantCoupon(
                UUID.randomUUID().toString(),
                code,
                normalizeBlank(request.description()),
                type,
                value,
                minOrder,
                request.maxUses(),
                0,
                validFrom,
                validUntil,
                true,
                Instant.now());

        coupons.add(0, created);
        tenant.setCoupons(coupons);
        tenantRepository.save(tenant);
        return created;
    }

    @Transactional
    public TenantCoupon toggleCoupon(String couponId, boolean active) {
        Tenant tenant = requireCurrentTenant(true);
        List<TenantCoupon> coupons = new ArrayList<>(
                tenant.getCoupons() != null ? tenant.getCoupons() : List.of());
        for (int i = 0; i < coupons.size(); i++) {
            TenantCoupon c = coupons.get(i);
            if (c.id().equals(couponId)) {
                TenantCoupon updated = new TenantCoupon(
                        c.id(), c.code(), c.description(), c.discountType(), c.discountValue(),
                        c.minOrderAmount(), c.maxUses(), c.usedCount(), c.validFrom(), c.validUntil(),
                        active, c.createdAt());
                coupons.set(i, updated);
                tenant.setCoupons(coupons);
                tenantRepository.save(tenant);
                return updated;
            }
        }
        throw new ResourceNotFoundException("El cupón no existe.");
    }

    @Transactional
    public void deleteCoupon(String couponId) {
        Tenant tenant = requireCurrentTenant(true);
        List<TenantCoupon> coupons = new ArrayList<>(
                tenant.getCoupons() != null ? tenant.getCoupons() : List.of());
        boolean removed = coupons.removeIf(c -> c.id().equals(couponId));
        if (!removed) {
            throw new ResourceNotFoundException("El cupón no existe.");
        }
        tenant.setCoupons(coupons);
        tenantRepository.save(tenant);
    }

    @Transactional(readOnly = true)
    public CouponValidationResponse validateCouponForCurrentTenant(String rawCode, BigDecimal subtotal) {
        Tenant tenant = requireCurrentTenant(false);
        return evaluateCoupon(tenant, rawCode, subtotal);
    }

    public CouponValidationResponse validateCouponPublic(String slug, String rawCode, BigDecimal subtotal) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .filter(Tenant::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));
        return evaluateCoupon(tenant, rawCode, subtotal);
    }

    /**
     * Valida y consume un cupón de forma atómica al cobrar o crear un pedido.
     * Incrementa {@code usedCount} bajo lock pesimista del tenant.
     */
    @Transactional
    public AppliedCoupon consumeCoupon(UUID tenantId, String rawCode, BigDecimal subtotal) {
        if (rawCode == null || rawCode.isBlank()) {
            return AppliedCoupon.NONE;
        }
        Tenant tenant = tenantRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));

        CouponValidationResponse eval = evaluateCoupon(tenant, rawCode, subtotal);
        if (!eval.valid()) {
            throw new BusinessRuleException(eval.message());
        }

        List<TenantCoupon> coupons = new ArrayList<>(
                tenant.getCoupons() != null ? tenant.getCoupons() : List.of());
        for (int i = 0; i < coupons.size(); i++) {
            TenantCoupon c = coupons.get(i);
            if (c.code().equalsIgnoreCase(eval.code())) {
                coupons.set(i, new TenantCoupon(
                        c.id(), c.code(), c.description(), c.discountType(), c.discountValue(),
                        c.minOrderAmount(), c.maxUses(), c.usedCount() + 1, c.validFrom(),
                        c.validUntil(), c.active(), c.createdAt()));
                break;
            }
        }
        tenant.setCoupons(coupons);
        tenantRepository.save(tenant);
        return new AppliedCoupon(eval.code(), eval.discountAmount());
    }

    public CouponValidationResponse evaluateCoupon(Tenant tenant, String rawCode, BigDecimal subtotal) {
        BigDecimal safeSubtotal = (subtotal != null && subtotal.signum() > 0)
                ? subtotal.setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        String code = normalizeCode(rawCode);

        List<TenantCoupon> coupons = tenant.getCoupons() != null ? tenant.getCoupons() : List.of();
        TenantCoupon match = coupons.stream()
                .filter(c -> c.code().equalsIgnoreCase(code))
                .findFirst()
                .orElse(null);

        if (match == null) {
            return invalidCoupon(code, safeSubtotal, "El cupón '" + code + "' no existe.");
        }
        if (!match.active()) {
            return invalidCoupon(code, safeSubtotal, "El cupón '" + code + "' está pausado.");
        }

        LocalDate today = tenantToday(tenant);
        if (match.validFrom() != null && !match.validFrom().isBlank()) {
            LocalDate start = LocalDate.parse(match.validFrom());
            if (today.isBefore(start)) {
                return invalidCoupon(code, safeSubtotal, "El cupón '" + code + "' inicia el " + match.validFrom() + ".");
            }
        }
        if (match.validUntil() != null && !match.validUntil().isBlank()) {
            LocalDate end = LocalDate.parse(match.validUntil());
            if (today.isAfter(end)) {
                return invalidCoupon(code, safeSubtotal, "El cupón '" + code + "' ya venció el " + match.validUntil() + ".");
            }
        }
        if (match.maxUses() != null && match.usedCount() >= match.maxUses()) {
            return invalidCoupon(code, safeSubtotal, "El cupón '" + code + "' ya alcanzó su límite de usos.");
        }
        BigDecimal minOrder = match.minOrderAmount() != null ? match.minOrderAmount() : BigDecimal.ZERO;
        if (safeSubtotal.compareTo(minOrder) < 0) {
            return invalidCoupon(code, safeSubtotal,
                    "Este cupón requiere un consumo mínimo de $" + minOrder.setScale(2, RoundingMode.HALF_UP) + ".");
        }

        BigDecimal discount;
        if (match.discountType() == CouponDiscountType.PERCENT) {
            discount = safeSubtotal.multiply(match.discountValue())
                    .divide(HUNDRED, 10, RoundingMode.HALF_UP)
                    .setScale(2, RoundingMode.HALF_UP);
        } else {
            discount = match.discountValue().setScale(2, RoundingMode.HALF_UP);
        }
        if (discount.compareTo(safeSubtotal) > 0) {
            discount = safeSubtotal;
        }
        BigDecimal finalSubtotal = safeSubtotal.subtract(discount).setScale(2, RoundingMode.HALF_UP);

        return new CouponValidationResponse(
                true,
                match.code(),
                match.description(),
                match.discountType().name(),
                match.discountValue(),
                discount,
                finalSubtotal,
                "Cupón aplicado: -$" + discount);
    }

    // -------------------------------------------------------------------------
    // PROGRAMA DE LEALTAD / TARJETA DE SELLOS DIGITAL
    // -------------------------------------------------------------------------

    @Transactional(readOnly = true)
    public LoyaltyConfigResponse getLoyaltyConfig() {
        return LoyaltyConfigResponse.from(requireCurrentTenant(false));
    }

    @Transactional
    public LoyaltyConfigResponse updateLoyaltyConfig(UpdateLoyaltyConfigRequest request) {
        Tenant tenant = requireCurrentTenant(true);
        if (request.enabled() != null) {
            tenant.setLoyaltyEnabled(request.enabled());
        }
        if (request.stampsTarget() != null) {
            tenant.setLoyaltyStampsTarget(request.stampsTarget());
        }
        if (request.rewardTitle() != null && !request.rewardTitle().isBlank()) {
            tenant.setLoyaltyRewardTitle(request.rewardTitle().trim());
        }
        if (request.minSpend() != null) {
            tenant.setLoyaltyMinSpend(request.minSpend().setScale(2, RoundingMode.HALF_UP));
        }
        tenantRepository.save(tenant);
        return LoyaltyConfigResponse.from(tenant);
    }

    @Transactional(readOnly = true)
    public List<LoyaltyMember> listLoyaltyMembers() {
        Tenant tenant = requireCurrentTenant(false);
        List<LoyaltyMember> list = tenant.getLoyaltyMembers() != null ? tenant.getLoyaltyMembers() : List.of();
        return list.stream()
                .sorted(Comparator
                        .comparingInt(LoyaltyMember::rewardsAvailable).reversed()
                        .thenComparingInt(LoyaltyMember::totalVisits).reversed())
                .toList();
    }

    @Transactional(readOnly = true)
    public LoyaltyDtos.CardResponse lookupCardCurrentTenant(String rawPhone) {
        Tenant tenant = requireCurrentTenant(false);
        return buildCardResponse(tenant, rawPhone);
    }

    public LoyaltyDtos.CardResponse lookupCardPublic(String slug, String rawPhone) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .filter(Tenant::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));
        return buildCardResponse(tenant, rawPhone);
    }

    public LoyaltyDtos.CardResponse enrollPublic(String slug, LoyaltyDtos.EnrollRequest request) {
        Tenant tenant = tenantRepository.findBySlug(slug)
                .filter(Tenant::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante '" + slug + "' no existe."));
        if (!tenant.isLoyaltyEnabled()) {
            throw new BusinessRuleException("El programa de lealtad no está activo en este restaurante.");
        }
        return TenantContext.callAs(tenant.getId(), () -> transactionTemplate.execute(status -> {
            Tenant locked = tenantRepository.findByIdForUpdate(tenant.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));
            String phone = normalizePhone(request.customerPhone());
            List<LoyaltyMember> members = new ArrayList<>(
                    locked.getLoyaltyMembers() != null ? locked.getLoyaltyMembers() : List.of());

            LoyaltyMember existing = members.stream()
                    .filter(m -> m.customerPhone().equals(phone))
                    .findFirst()
                    .orElse(null);

            if (existing == null) {
                if (members.size() >= MAX_MEMBERS) {
                    throw new BusinessRuleException("El programa alcanzó el límite de miembros registrados.");
                }
                LoyaltyMember created = new LoyaltyMember(
                        UUID.randomUUID().toString(),
                        phone,
                        request.customerName().trim(),
                        normalizeBlank(request.customerEmail()),
                        0,
                        0,
                        0,
                        0,
                        BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                        null,
                        Instant.now());
                members.add(0, created);
                locked.setLoyaltyMembers(members);
                tenantRepository.save(locked);
            }
            return buildCardResponse(locked, phone);
        }));
    }

    /**
     * Acredita un sello al cliente si cumple el consumo minimo configurado.
     * Al alcanzar {@code loyaltyStampsTarget}, convierte los sellos en +1 premio disponible.
     */
    @Transactional
    public LoyaltyMember earnStamp(UUID tenantId, String rawPhone, String customerName, BigDecimal amountSpent) {
        if (tenantId == null || rawPhone == null || rawPhone.isBlank()) {
            return null;
        }
        Tenant tenant = tenantRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));
        if (!tenant.isLoyaltyEnabled()) {
            return null;
        }

        BigDecimal spent = amountSpent != null ? amountSpent.setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal minSpend = tenant.getLoyaltyMinSpend() != null ? tenant.getLoyaltyMinSpend() : BigDecimal.ZERO;
        if (spent.compareTo(minSpend) < 0) {
            return null;
        }

        String phone = normalizePhone(rawPhone);
        int target = Math.max(2, tenant.getLoyaltyStampsTarget());
        Instant now = Instant.now();

        List<LoyaltyMember> members = new ArrayList<>(
                tenant.getLoyaltyMembers() != null ? tenant.getLoyaltyMembers() : List.of());

        int idx = -1;
        for (int i = 0; i < members.size(); i++) {
            if (members.get(i).customerPhone().equals(phone)) {
                idx = i;
                break;
            }
        }

        LoyaltyMember updated;
        if (idx >= 0) {
            LoyaltyMember cur = members.get(idx);
            int nextStamps = cur.stamps() + 1;
            int bonusRewards = nextStamps / target;
            int remainingStamps = nextStamps % target;
            String effectiveName = (customerName != null && !customerName.isBlank())
                    ? customerName.trim()
                    : cur.customerName();
            updated = new LoyaltyMember(
                    cur.id(),
                    cur.customerPhone(),
                    effectiveName,
                    cur.customerEmail(),
                    remainingStamps,
                    cur.totalVisits() + 1,
                    cur.rewardsAvailable() + bonusRewards,
                    cur.rewardsRedeemed(),
                    (cur.totalSpent() != null ? cur.totalSpent() : BigDecimal.ZERO).add(spent).setScale(2, RoundingMode.HALF_UP),
                    now,
                    cur.createdAt());
            members.set(idx, updated);
        } else {
            int bonusRewards = 1 / target;
            int remainingStamps = 1 % target;
            String effectiveName = (customerName != null && !customerName.isBlank())
                    ? customerName.trim()
                    : "Cliente " + phone.substring(Math.max(0, phone.length() - 4));
            updated = new LoyaltyMember(
                    UUID.randomUUID().toString(),
                    phone,
                    effectiveName,
                    null,
                    remainingStamps,
                    1,
                    bonusRewards,
                    0,
                    spent,
                    now,
                    now);
            members.add(0, updated);
        }

        tenant.setLoyaltyMembers(members);
        tenantRepository.save(tenant);
        return updated;
    }

    @Transactional
    public LoyaltyMember redeemReward(UUID tenantId, String rawPhone) {
        Tenant tenant = tenantRepository.findByIdForUpdate(tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));
        String phone = normalizePhone(rawPhone);

        List<LoyaltyMember> members = new ArrayList<>(
                tenant.getLoyaltyMembers() != null ? tenant.getLoyaltyMembers() : List.of());
        for (int i = 0; i < members.size(); i++) {
            LoyaltyMember cur = members.get(i);
            if (cur.customerPhone().equals(phone)) {
                if (cur.rewardsAvailable() <= 0) {
                    throw new BusinessRuleException("Este cliente todavía no tiene premios disponibles para canjear.");
                }
                LoyaltyMember updated = new LoyaltyMember(
                        cur.id(),
                        cur.customerPhone(),
                        cur.customerName(),
                        cur.customerEmail(),
                        cur.stamps(),
                        cur.totalVisits(),
                        cur.rewardsAvailable() - 1,
                        cur.rewardsRedeemed() + 1,
                        cur.totalSpent(),
                        Instant.now(),
                        cur.createdAt());
                members.set(i, updated);
                tenant.setLoyaltyMembers(members);
                tenantRepository.save(tenant);
                return updated;
            }
        }
        throw new ResourceNotFoundException("No se encontró una tarjeta de lealtad para el teléfono indicado.");
    }

    private LoyaltyDtos.CardResponse buildCardResponse(Tenant tenant, String rawPhone) {
        String phone = normalizePhone(rawPhone);
        LoyaltyMember member = (tenant.getLoyaltyMembers() != null ? tenant.getLoyaltyMembers() : List.<LoyaltyMember>of())
                .stream()
                .filter(m -> m.customerPhone().equals(phone))
                .findFirst()
                .orElse(null);
        return new LoyaltyDtos.CardResponse(
                tenant.isLoyaltyEnabled(),
                Math.max(2, tenant.getLoyaltyStampsTarget()),
                tenant.getLoyaltyRewardTitle() != null ? tenant.getLoyaltyRewardTitle() : "Postre o bebida de cortesía",
                tenant.getLoyaltyMinSpend() != null ? tenant.getLoyaltyMinSpend() : BigDecimal.ZERO,
                member);
    }

    private Tenant requireCurrentTenant(boolean forUpdate) {
        UUID tenantId = TenantContext.require();
        return (forUpdate ? tenantRepository.findByIdForUpdate(tenantId) : tenantRepository.findById(tenantId))
                .orElseThrow(() -> new ResourceNotFoundException("Restaurante no encontrado."));
    }

    private CouponValidationResponse invalidCoupon(String code, BigDecimal subtotal, String message) {
        return new CouponValidationResponse(
                false, code, null, null, BigDecimal.ZERO, BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                subtotal, message);
    }

    private LocalDate tenantToday(Tenant tenant) {
        try {
            return LocalDate.now(ZoneId.of(tenant.getTimezone() != null ? tenant.getTimezone() : "America/Mexico_City"));
        } catch (Exception ex) {
            return LocalDate.now();
        }
    }

    private String normalizeCode(String raw) {
        if (raw == null) return "";
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    public static String normalizePhone(String raw) {
        if (raw == null) {
            throw new BusinessRuleException("Ingresa un número de teléfono o WhatsApp válido.");
        }
        String digits = raw.replaceAll("[^0-9]", "");
        if (digits.length() < 7) {
            throw new BusinessRuleException("El teléfono debe tener al menos 7 dígitos.");
        }
        return digits;
    }

    private String normalizeBlank(String raw) {
        if (raw == null) return null;
        String t = raw.trim();
        return t.isEmpty() ? null : t;
    }
}
