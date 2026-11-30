package com.callejon9.platform.tenant.repository;

import com.callejon9.platform.tenant.domain.Tenant;
import com.callejon9.platform.subscription.domain.SubscriptionStatus;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TenantRepository extends JpaRepository<Tenant, UUID> {

    Optional<Tenant> findBySlug(String slug);

    boolean existsBySlug(String slug);

    /** Solo la zona horaria: el calendario la consulta en cada peticion y no necesita la entidad. */
    @Query("select t.timezone from Tenant t where t.id = :id")
    Optional<String> findTimezoneById(@Param("id") UUID id);

    /**
     * Igual que {@code findById}, pero con {@code SELECT ... FOR UPDATE}: serializa
     * operaciones "leer conteo, decidir, escribir" que corren sobre el mismo tenant
     * (ver {@code UserService.setActive} y {@code PlanLimitService.assertCanAddUser}).
     * Sin este lock, dos peticiones concurrentes leen ambas el conteo previo a
     * cualquier escritura y las dos pasan la validacion, aunque juntas la violen.
     * {@code tenants} no tiene RLS -- es el catalogo de control-plane -- asi que
     * bloquear esta fila no requiere ningun tenant activo en {@link
     * com.callejon9.tenancy.TenantContext}.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select t from Tenant t where t.id = :id")
    Optional<Tenant> findByIdForUpdate(@Param("id") UUID id);

    /**
     * Restaurantes para el panel de plataforma, sin el tenant tecnico. Todos
     * los filtros son opcionales: {@code search} ya llega en minusculas y con
     * comodines; {@code planCode} filtra por el plan de la suscripcion vigente.
     */
    @Query("""
            select t from Tenant t
             where t.id <> :excludedTenantId
               and (:search is null or lower(t.name) like :search or lower(t.slug) like :search)
               and (:active is null or t.active = :active)
               and (:planCode is null or exists (
                     select 1 from Subscription s, Plan p
                      where s.tenantId = t.id and p.id = s.planId
                        and s.status in :currentStatuses and p.code = :planCode))
            """)
    Page<Tenant> searchForPlatform(
            @Param("excludedTenantId") UUID excludedTenantId,
            @Param("search") String search,
            @Param("active") Boolean active,
            @Param("planCode") String planCode,
            @Param("currentStatuses") Collection<SubscriptionStatus> currentStatuses,
            Pageable pageable);

    @Query("select count(t) from Tenant t where t.id <> :excludedTenantId and t.active = :active")
    long countByActiveExcluding(@Param("excludedTenantId") UUID excludedTenantId,
                                @Param("active") boolean active);

    @Query("select count(t) from Tenant t where t.id <> :excludedTenantId and t.createdAt >= :since")
    long countCreatedSinceExcluding(@Param("excludedTenantId") UUID excludedTenantId,
                                    @Param("since") Instant since);
}
