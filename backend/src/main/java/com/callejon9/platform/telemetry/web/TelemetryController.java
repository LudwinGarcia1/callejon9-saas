package com.callejon9.platform.telemetry.web;

import com.callejon9.platform.telemetry.service.TelemetryEnvironment;
import com.callejon9.platform.telemetry.service.TelemetryPeriod;
import com.callejon9.platform.telemetry.service.TelemetryReport;
import com.callejon9.platform.telemetry.service.TelemetryService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Telemetria de toda la plataforma (metricas, trazas, logs e issues de Sentry).
 *
 * <p>Solo SUPER_ADMIN: los datos mezclan a todos los restaurantes. SecurityConfig
 * ya cierra /api/v1/platform/**; la anotacion deja la regla visible aqui.
 */
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RestController
@RequestMapping("/api/v1/platform/telemetry")
public class TelemetryController {

    private final TelemetryService telemetryService;

    public TelemetryController(TelemetryService telemetryService) {
        this.telemetryService = telemetryService;
    }

    @GetMapping
    public TelemetryReport report(
            @RequestParam(defaultValue = "24h") String period,
            @RequestParam(defaultValue = "production") String environment) {
        return telemetryService.report(
                TelemetryPeriod.fromCode(period), TelemetryEnvironment.fromCode(environment));
    }
}
