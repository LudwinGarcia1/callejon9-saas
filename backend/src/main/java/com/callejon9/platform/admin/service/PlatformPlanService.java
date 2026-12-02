package com.callejon9.platform.admin.service;

import com.callejon9.platform.plan.domain.Plan;
import com.callejon9.platform.plan.repository.PlanRepository;
import com.callejon9.platform.subscription.repository.SubscriptionRepository;
import com.callejon9.shared.error.BusinessRuleException;
import com.callejon9.shared.error.ResourceNotFoundException;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Catalogo de planes editable por el super administrador.
 *
 * <p>Los planes no se borran: una suscripcion historica no puede quedar
 * apuntando a un plan inexistente. El codigo es inmutable porque es la clave
 * que usan el signup y la documentacion; nombre, precio y limites si cambian.
 * Bajar un limite no quita nada a quien ya lo supera: {@code PlanLimitService}
 * solo impide nuevas altas.
 */
@Service
public class PlatformPlanService {

    private static final Logger log = LoggerFactory.getLogger(PlatformPlanService.class);

    public record PlanView(String code, String name, BigDecimal priceMonthly,
                           int maxUsers, int maxTables, long restaurants) {
    }

    public record PlanCommand(String name, BigDecimal priceMonthly, int maxUsers, int maxTables) {
    }

    private final PlanRepository planRepository;
    private final SubscriptionRepository subscriptionRepository;

    public PlatformPlanService(PlanRepository planRepository, SubscriptionRepository subscriptionRepository) {
        this.planRepository = planRepository;
        this.subscriptionRepository = subscriptionRepository;
    }

    @Transactional(readOnly = true)
    public List<PlanView> list() {
        return planRepository.findAll().stream()
                .sorted(Comparator.comparing(Plan::getPriceMonthly).thenComparing(Plan::getCode))
                .map(this::toView)
                .toList();
    }

    @Transactional
    public PlanView create(String code, PlanCommand command, UUID actorId) {
        if (planRepository.findByCode(code).isPresent()) {
            throw new BusinessRuleException("Ya existe un plan con el codigo " + code + ".");
        }
        Plan plan = Plan.builder()
                .code(code)
                .name(command.name().trim())
                .priceMonthly(command.priceMonthly())
                .maxUsers(command.maxUsers())
                .maxTables(command.maxTables())
                .build();
        Plan saved = planRepository.save(plan);
        log.info("Super administrador {} creo el plan {}", actorId, saved.getId());
        return toView(saved);
    }

    @Transactional
    public PlanView update(String code, PlanCommand command, UUID actorId) {
        Plan plan = planRepository.findByCode(code)
                .orElseThrow(() -> new ResourceNotFoundException("El plan " + code + " no existe."));
        plan.setName(command.name().trim());
        plan.setPriceMonthly(command.priceMonthly());
        plan.setMaxUsers(command.maxUsers());
        plan.setMaxTables(command.maxTables());
        Plan saved = planRepository.save(plan);
        log.info("Super administrador {} edito el plan {}", actorId, saved.getId());
        return toView(saved);
    }

    private PlanView toView(Plan plan) {
        long restaurants = plan.getId() == null ? 0
                : subscriptionRepository.countByPlanIdAndStatusIn(plan.getId(),
                        PlatformTenantService.CURRENT_STATUSES);
        return new PlanView(plan.getCode(), plan.getName(), plan.getPriceMonthly(),
                plan.getMaxUsers(), plan.getMaxTables(), restaurants);
    }
}
