package com.callejon9.platform.subscription.repository;

import com.callejon9.platform.subscription.domain.Subscription;
import com.callejon9.platform.subscription.domain.SubscriptionStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SubscriptionRepository extends JpaRepository<Subscription, UUID> {

    Optional<Subscription> findByTenantIdAndStatusIn(
            UUID tenantId, Collection<SubscriptionStatus> statuses);

    /** Suscripciones vigentes de varios restaurantes a la vez, para una pagina del panel. */
    List<Subscription> findByTenantIdInAndStatusIn(
            Collection<UUID> tenantIds, Collection<SubscriptionStatus> statuses);

    /** Historial de un restaurante, la mas reciente primero. */
    List<Subscription> findByTenantIdOrderByStartedAtDescCreatedAtDesc(UUID tenantId);

    long countByPlanIdAndStatusIn(UUID planId, Collection<SubscriptionStatus> statuses);

    /**
     * Suscripciones vigentes por plan, sin contar el tenant tecnico de la
     * plataforma. Cada fila: plan id, estado, conteo.
     */
    @Query("""
            select s.planId, s.status, count(s)
              from Subscription s
             where s.tenantId <> :excludedTenantId
               and s.status in :statuses
             group by s.planId, s.status
            """)
    List<Object[]> countByPlanAndStatus(
            @Param("excludedTenantId") UUID excludedTenantId,
            @Param("statuses") Collection<SubscriptionStatus> statuses);
}
