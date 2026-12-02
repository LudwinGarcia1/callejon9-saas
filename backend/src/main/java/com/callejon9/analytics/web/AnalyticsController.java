package com.callejon9.analytics.web;

import com.callejon9.analytics.service.AnalyticsService;
import com.callejon9.analytics.service.InsightsService;
import com.callejon9.analytics.web.dto.AnalyticsResponse;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** La analitica es solo de quien administra el restaurante. */
@PreAuthorize("hasRole('ADMIN')")
@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {

    private final AnalyticsService analyticsService;
    private final InsightsService insightsService;

    public AnalyticsController(AnalyticsService analyticsService, InsightsService insightsService) {
        this.analyticsService = analyticsService;
        this.insightsService = insightsService;
    }

    /** Pronostico de la proxima semana, horas pico y alertas; calculados en el servidor (RLS). */
    @GetMapping("/insights")
    public InsightsService.Insights insights() {
        return insightsService.insights();
    }

    @GetMapping
    public AnalyticsResponse analytics(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return analyticsService.getAnalytics(from, to);
    }
}
