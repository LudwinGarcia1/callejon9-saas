package com.callejon9.platform.admin.web;

import com.callejon9.platform.admin.service.PlatformTenantService;
import com.callejon9.platform.admin.service.PlatformTenantService.Overview;
import com.callejon9.platform.admin.service.PlatformTenantService.TenantDetail;
import com.callejon9.platform.admin.service.PlatformTenantService.TenantSummary;
import com.callejon9.platform.admin.web.dto.TenantPlanRequest;
import com.callejon9.platform.admin.web.dto.TenantStatusRequest;
import com.callejon9.shared.web.PageQuery;
import com.callejon9.shared.web.PageResponse;
import jakarta.validation.Valid;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Restaurantes de la plataforma. Solo SUPER_ADMIN: SecurityConfig ya cierra
 * /api/v1/platform/**; la anotacion deja la regla visible aqui.
 */
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RestController
@RequestMapping("/api/v1/platform")
public class PlatformTenantController {

    private static final Map<String, String> SORTS = Map.of(
            "name", "name",
            "createdAt", "createdAt");

    private final PlatformTenantService tenantService;

    public PlatformTenantController(PlatformTenantService tenantService) {
        this.tenantService = tenantService;
    }

    @GetMapping("/overview")
    public Overview overview() {
        return tenantService.overview();
    }

    @GetMapping("/tenants")
    public PageResponse<TenantSummary> list(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String plan,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String sort) {
        var pageable = PageQuery.of(page, size, sort, SORTS, Sort.by(Sort.Direction.DESC, "createdAt"));
        return PageResponse.from(tenantService.search(search, active, plan, pageable));
    }

    @GetMapping("/tenants/{id}")
    public TenantDetail detail(@PathVariable UUID id) {
        return tenantService.detail(id);
    }

    @PatchMapping("/tenants/{id}/status")
    public TenantDetail setStatus(@PathVariable UUID id, @Valid @RequestBody TenantStatusRequest request,
                                  Authentication authentication) {
        return tenantService.setActive(id, request.active(), actorOf(authentication));
    }

    @PutMapping("/tenants/{id}/plan")
    public TenantDetail changePlan(@PathVariable UUID id, @Valid @RequestBody TenantPlanRequest request,
                                   Authentication authentication) {
        return tenantService.changePlan(id, request.planCode().trim(), actorOf(authentication));
    }

    private static UUID actorOf(Authentication authentication) {
        return (UUID) authentication.getPrincipal();
    }
}
