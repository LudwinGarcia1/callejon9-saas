package com.callejon9.platform.plan.web;

import com.callejon9.platform.admin.service.PlatformPlanService;
import com.callejon9.platform.admin.service.PlatformPlanService.PlanView;
import com.callejon9.platform.admin.web.dto.CreatePlanRequest;
import com.callejon9.platform.admin.web.dto.PlanRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Solo SUPER_ADMIN. SecurityConfig ya cierra /api/v1/platform/**; la anotacion deja la regla visible aqui. */
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RestController
@RequestMapping("/api/v1/platform/plans")
public class PlanController {

    private final PlatformPlanService planService;

    public PlanController(PlatformPlanService planService) {
        this.planService = planService;
    }

    /** Planes ordenados por precio, con cuantos restaurantes los tienen vigentes. */
    @GetMapping
    public List<PlanView> list() {
        return planService.list();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PlanView create(@Valid @RequestBody CreatePlanRequest request, Authentication authentication) {
        return planService.create(request.code(), request.toCommand(), (UUID) authentication.getPrincipal());
    }

    @PutMapping("/{code}")
    public PlanView update(@PathVariable String code, @Valid @RequestBody PlanRequest request,
                           Authentication authentication) {
        return planService.update(code, request.toCommand(), (UUID) authentication.getPrincipal());
    }
}
