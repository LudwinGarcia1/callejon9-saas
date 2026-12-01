package com.callejon9.platform.telemetry.web;

import com.callejon9.platform.telemetry.service.PublicStatusService;
import com.callejon9.platform.telemetry.service.PublicStatusService.PublicStatus;
import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Estado publico de RestoHub para la pagina /status, sin sesion. Solo
 * agregados: ver {@link PublicStatusService}.
 */
@RestController
public class PublicStatusController {

    private final PublicStatusService statusService;

    public PublicStatusController(PublicStatusService statusService) {
        this.statusService = statusService;
    }

    @GetMapping("/api/v1/public/status")
    public ResponseEntity<PublicStatus> status() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofSeconds(30)).cachePublic())
                .body(statusService.status());
    }
}
