package com.callejon9.platform.admin.service;

import com.callejon9.auth.repository.RefreshTokenRepository;
import com.callejon9.platform.plan.domain.Plan;
import com.callejon9.platform.plan.repository.PlanRepository;
import com.callejon9.platform.subscription.domain.Subscription;
import com.callejon9.platform.subscription.domain.SubscriptionStatus;
import com.callejon9.platform.subscription.repository.SubscriptionRepository;
import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.tenant.repository.TenantRepository;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import com.callejon9.table.repository.RestaurantTableRepository;
import com.callejon9.tenancy.TenantContext;
import com.callejon9.user.repository.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Operacion de los restaurantes desde el panel de plataforma (solo SUPER_ADMIN).
 *
 * <p>{@code tenants}, {@code subscriptions} y {@code plans} son plano de
 * control, sin RLS. Los conteos de usuarios y mesas, en cambio, viven en tablas
 * con RLS: se leen dentro de una transaccion abierta con el
 * {@link TenantContext} del restaurante consultado, el mismo patron que usa
 * {@code AccessTokenVerifier}. Esa transaccion solo cuenta filas; nunca
 * devuelve datos del restaurante. La autoridad para elegir el restaurante es
 * el rol SUPER_ADMIN firmado en el JWT, no el id que llega en la ruta.
 */
@Service
public class PlatformTenantService {

    private static final Logger log = LoggerFactory.getLogger(PlatformTenantService.class);

    /** Slug del tenant tecnico al que pertenece el super administrador (V6). */
    static final String PLATFORM_SLUG = "platform";

    static final Set<SubscriptionStatus> CURRENT_STATUSES =
            Set.of(SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIALING);

    /** Duracion de un periodo cuando la suscripcion vigente no trae fecha de corte. */
    private static final long PERIOD_DAYS = 30;

    private final TenantRepository tenantRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PlanRepository planRepository;
    private final UserRepository userRepository;
    private final RestaurantTableRepository tableRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final TransactionTemplate transaction;
    private final TransactionTemplate readOnlyTransaction;
    private final Clock clock;

    @Autowired
    public PlatformTenantService(
            TenantRepository tenantRepository,
            SubscriptionRepository subscriptionRepository,
            PlanRepository planRepository,
            UserRepository userRepository,
            RestaurantTableRepository tableRepository,
            RefreshTokenRepository refreshTokenRepository,
            PlatformTransactionManager transactionManager) {
        this(tenantRepository, subscriptionRepository, planRepository, userRepository,
                tableRepository, refreshTokenRepository, transactionManager, Clock.systemUTC());
    }

    PlatformTenantService(
            TenantRepository tenantRepository,
            SubscriptionRepository subscriptionRepository,
            PlanRepository planRepository,
            UserRepository userRepository,
            RestaurantTableRepository tableRepository,
            RefreshTokenRepository refreshTokenRepository,
            PlatformTransactionManager transactionManager,
            Clock clock) {
        this.tenantRepository = tenantRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.planRepository = planRepository;
        this.userRepository = userRepository;
        this.tableRepository = tableRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.transaction = new TransactionTemplate(transactionManager);
        this.readOnlyTransaction = new TransactionTemplate(transactionManager);
        this.readOnlyTransaction.setReadOnly(true);
        this.clock = clock;
    }

    // --- Vistas ------------------------------------------------------------

    public record TenantSummary(
            UUID id, String name, String slug, boolean active, Instant createdAt,
            String planCode, String planName, BigDecimal priceMonthly,
            SubscriptionStatus subscriptionStatus, Instant currentPeriodEnd) {
    }

    public record Usage(long users, int maxUsers, long tables, int maxTables) {
    }

    public record SubscriptionEntry(
            String planCode, String planName, SubscriptionStatus status,
            Instant startedAt, Instant currentPeriodEnd, Instant canceledAt) {
    }

    public record TenantDetail(TenantSummary summary, String timezone, Usage usage,
                               List<SubscriptionEntry> history) {
    }

    public record PlanCount(String code, String name, BigDecimal priceMonthly, long restaurants) {
    }

    public record Overview(
            long restaurants, long activeRestaurants, long inactiveRestaurants,
            long newLast30Days, long trialing, BigDecimal monthlyRecurringRevenue,
            List<PlanCount> byPlan) {
    }

    // --- Consultas ---------------------------------------------------------

    public Page<TenantSummary> search(String search, Boolean active, String planCode, Pageable pageable) {
        return readOnlyTransaction.execute(status -> {
            UUID platformId = platformTenantId();
            String pattern = search == null || search.isBlank()
                    ? null
                    : "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
            String plan = planCode == null || planCode.isBlank() ? null : planCode.trim();
            Page<Tenant> page = tenantRepository.searchForPlatform(
                    platformId, pattern, active, plan, CURRENT_STATUSES, pageable);

            List<UUID> ids = page.getContent().stream().map(Tenant::getId).toList();
            Map<UUID, Subscription> current = ids.isEmpty() ? Map.of()
                    : subscriptionRepository.findByTenantIdInAndStatusIn(ids, CURRENT_STATUSES).stream()
                            .collect(Collectors.toMap(Subscription::getTenantId, Function.identity(),
                                    (first, second) -> first));
            Map<UUID, Plan> plans = plansById();
            return page.map(tenant -> summaryOf(tenant, current.get(tenant.getId()), plans));
        });
    }

    private record LoadedTenant(Tenant tenant, TenantSummary summary,
                                List<SubscriptionEntry> history, Plan currentPlan) {
    }

    public TenantDetail detail(UUID tenantId) {
        LoadedTenant loaded = readOnlyTransaction.execute(status -> {
            Tenant tenant = requireRestaurant(tenantId);
            Map<UUID, Plan> plans = plansById();
            List<Subscription> subscriptions =
                    subscriptionRepository.findByTenantIdOrderByStartedAtDescCreatedAtDesc(tenantId);
            Subscription current = subscriptions.stream()
                    .filter(s -> CURRENT_STATUSES.contains(s.getStatus()))
                    .findFirst().orElse(null);
            List<SubscriptionEntry> history = subscriptions.stream()
                    .map(s -> {
                        Plan plan = plans.get(s.getPlanId());
                        return new SubscriptionEntry(
                                plan == null ? null : plan.getCode(),
                                plan == null ? null : plan.getName(),
                                s.getStatus(), s.getStartedAt(), s.getCurrentPeriodEnd(), s.getCanceledAt());
                    })
                    .toList();
            return new LoadedTenant(tenant, summaryOf(tenant, current, plans), history,
                    current == null ? null : plans.get(current.getPlanId()));
        });

        if (loaded == null) {
            throw new IllegalStateException("La consulta del restaurante no devolvio resultado.");
        }
        long[] counts = countUsage(tenantId);
        Plan plan = loaded.currentPlan();
        Usage usage = new Usage(counts[0], plan == null ? 0 : plan.getMaxUsers(),
                counts[1], plan == null ? 0 : plan.getMaxTables());
        return new TenantDetail(loaded.summary(), loaded.tenant().getTimezone(), usage, loaded.history());
    }

    public Overview overview() {
        return readOnlyTransaction.execute(status -> {
            UUID platformId = platformTenantId();
            long active = tenantRepository.countByActiveExcluding(platformId, true);
            long inactive = tenantRepository.countByActiveExcluding(platformId, false);
            long recent = tenantRepository.countCreatedSinceExcluding(
                    platformId, clock.instant().minus(30, ChronoUnit.DAYS));

            Map<UUID, Plan> plans = plansById();
            Map<UUID, Long> restaurantsByPlan = new LinkedHashMap<>();
            long trialing = 0;
            BigDecimal mrr = BigDecimal.ZERO;
            for (Object[] row : subscriptionRepository.countByPlanAndStatus(platformId, CURRENT_STATUSES)) {
                UUID planId = (UUID) row[0];
                SubscriptionStatus subscriptionStatus = (SubscriptionStatus) row[1];
                long count = ((Number) row[2]).longValue();
                restaurantsByPlan.merge(planId, count, Long::sum);
                if (subscriptionStatus == SubscriptionStatus.TRIALING) {
                    trialing += count;
                } else if (plans.containsKey(planId)) {
                    // Solo ACTIVE genera ingreso: una prueba no se cobra.
                    mrr = mrr.add(plans.get(planId).getPriceMonthly().multiply(BigDecimal.valueOf(count)));
                }
            }
            List<PlanCount> byPlan = plans.values().stream()
                    .sorted(Comparator.comparing(Plan::getPriceMonthly).thenComparing(Plan::getCode))
                    .map(plan -> new PlanCount(plan.getCode(), plan.getName(), plan.getPriceMonthly(),
                            restaurantsByPlan.getOrDefault(plan.getId(), 0L)))
                    .toList();
            return new Overview(active + inactive, active, inactive, recent, trialing, mrr, byPlan);
        });
    }

    // --- Operaciones -------------------------------------------------------

    /**
     * Desactiva o reactiva un restaurante. Desactivar es un bloqueo
     * administrativo, distinto del estado de cobro de la suscripcion: el login
     * ya rechaza a un tenant inactivo ({@code AuthService}), y aqui ademas se
     * revocan todas sus sesiones vivas en la misma transaccion, asi que cada
     * token emitido deja de valer en la siguiente peticion y el barrido de
     * WebSocket cierra los canales abiertos. Los datos no se tocan.
     *
     * <p>La transaccion se abre con el tenant del restaurante: {@code tenants}
     * no tiene RLS, y {@code refresh_tokens} si, de modo que la revocacion no
     * puede alcanzar a otro restaurante. Es idempotente.
     */
    public TenantDetail setActive(UUID tenantId, boolean active, UUID actorId) {
        // Valida existencia y que no sea la plataforma antes de fijar su contexto.
        readOnlyTransaction.executeWithoutResult(status -> requireRestaurant(tenantId));

        Integer revoked = TenantContext.callAs(tenantId, () -> transaction.execute(status -> {
            Tenant tenant = tenantRepository.findByIdForUpdate(tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("El restaurante no existe."));
            tenant.setActive(active);
            tenantRepository.save(tenant);
            return active ? 0 : refreshTokenRepository.revokeAllInCurrentTenant(clock.instant());
        }));

        log.info("Super administrador {} {} el restaurante {} (sesiones revocadas: {})",
                actorId, active ? "reactivo" : "desactivo", tenantId, revoked);
        return detail(tenantId);
    }

    /**
     * Mueve un restaurante a otro plan: cierra la suscripcion vigente
     * (CANCELED) y abre una ACTIVE con el plan nuevo, conservando la fecha de
     * corte del periodo en curso. Rechaza el cambio si el uso actual no cabe
     * en los limites del plan destino, para que ningun restaurante quede
     * excedido por una decision administrativa.
     *
     * <p>Bloquea la fila del tenant como {@code PlanLimitService}, asi que un
     * alta de usuario o mesa concurrente espera y relee el plan nuevo.
     */
    public TenantDetail changePlan(UUID tenantId, String planCode, UUID actorId) {
        readOnlyTransaction.executeWithoutResult(status -> requireRestaurant(tenantId));

        UUID previous = TenantContext.callAs(tenantId, () -> transaction.execute(status -> {
            tenantRepository.findByIdForUpdate(tenantId)
                    .orElseThrow(() -> new ResourceNotFoundException("El restaurante no existe."));
            Plan target = planRepository.findByCode(planCode)
                    .orElseThrow(() -> new ResourceNotFoundException("El plan " + planCode + " no existe."));

            Subscription current = subscriptionRepository
                    .findByTenantIdAndStatusIn(tenantId, CURRENT_STATUSES).orElse(null);
            if (current != null && current.getPlanId().equals(target.getId())) {
                throw new BusinessRuleException("El restaurante ya esta en el plan " + target.getCode() + ".");
            }

            long users = userRepository.countByTenantId(tenantId);
            long tables = tableRepository.countByActiveTrue();
            List<String> excess = new ArrayList<>();
            if (users > target.getMaxUsers()) {
                excess.add(users + " usuarios (el plan permite " + target.getMaxUsers() + ")");
            }
            if (tables > target.getMaxTables()) {
                excess.add(tables + " mesas activas (el plan permite " + target.getMaxTables() + ")");
            }
            if (!excess.isEmpty()) {
                throw new BusinessRuleException("El restaurante no cabe en el plan " + target.getCode()
                        + ": tiene " + String.join(" y ", excess)
                        + ". Debe dar de baja lo que sobra antes del cambio.");
            }

            Instant now = clock.instant();
            Instant periodEnd = now.plus(PERIOD_DAYS, ChronoUnit.DAYS);
            UUID previousPlanId = null;
            if (current != null) {
                if (current.getCurrentPeriodEnd() != null && current.getCurrentPeriodEnd().isAfter(now)) {
                    periodEnd = current.getCurrentPeriodEnd();
                }
                previousPlanId = current.getPlanId();
                current.setStatus(SubscriptionStatus.CANCELED);
                current.setCanceledAt(now);
                // Antes del alta: el indice unico admite una sola suscripcion vigente.
                subscriptionRepository.saveAndFlush(current);
            }
            subscriptionRepository.save(Subscription.builder()
                    .tenantId(tenantId)
                    .planId(target.getId())
                    .status(SubscriptionStatus.ACTIVE)
                    .startedAt(now)
                    .currentPeriodEnd(periodEnd)
                    .build());
            return previousPlanId;
        }));

        log.info("Super administrador {} cambio el plan del restaurante {} (plan anterior {})",
                actorId, tenantId, previous);
        return detail(tenantId);
    }

    // --- Apoyo -------------------------------------------------------------

    private long[] countUsage(UUID tenantId) {
        long[] counts = TenantContext.callAs(tenantId, () -> readOnlyTransaction.execute(status ->
                new long[] {userRepository.countByTenantId(tenantId), tableRepository.countByActiveTrue()}));
        return counts == null ? new long[] {0, 0} : counts;
    }

    private Tenant requireRestaurant(UUID tenantId) {
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("El restaurante no existe."));
        if (PLATFORM_SLUG.equals(tenant.getSlug())) {
            throw new BusinessRuleException("La plataforma no es un restaurante y no se puede operar desde aqui.");
        }
        return tenant;
    }

    private UUID platformTenantId() {
        return tenantRepository.findBySlug(PLATFORM_SLUG)
                .map(Tenant::getId)
                // Sin tenant tecnico nada se excluye: un id aleatorio no coincide con ninguno.
                .orElseGet(UUID::randomUUID);
    }

    private Map<UUID, Plan> plansById() {
        return planRepository.findAll().stream()
                .collect(Collectors.toMap(Plan::getId, Function.identity()));
    }

    private static TenantSummary summaryOf(Tenant tenant, Subscription subscription, Map<UUID, Plan> plans) {
        Plan plan = subscription == null ? null : plans.get(subscription.getPlanId());
        return new TenantSummary(
                tenant.getId(), tenant.getName(), tenant.getSlug(), tenant.isActive(), tenant.getCreatedAt(),
                plan == null ? null : plan.getCode(),
                plan == null ? null : plan.getName(),
                plan == null ? null : plan.getPriceMonthly(),
                subscription == null ? null : subscription.getStatus(),
                subscription == null ? null : subscription.getCurrentPeriodEnd());
    }
}
