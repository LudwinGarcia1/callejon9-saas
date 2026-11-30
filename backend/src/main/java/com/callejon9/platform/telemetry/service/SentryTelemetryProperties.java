package com.callejon9.platform.telemetry.service;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Lectura de la telemetria de Sentry para el panel de plataforma
 * ({@code app.telemetry.sentry.*}).
 *
 * <p>El token es de solo lectura (alcances {@code org:read}, {@code project:read}
 * y {@code event:read}) y vive solo en el servidor: el navegador nunca habla con
 * Sentry. Sin token, el panel responde 503 y explica que falta configurarlo.
 */
@ConfigurationProperties(prefix = "app.telemetry.sentry")
public record SentryTelemetryProperties(
        String apiUrl,
        String organization,
        String apiToken,
        Duration cacheTtl,
        Duration timeout) {

    public SentryTelemetryProperties {
        apiUrl = isBlank(apiUrl) ? "https://us.sentry.io" : apiUrl;
        organization = isBlank(organization) ? "restohub" : organization;
        cacheTtl = cacheTtl == null ? Duration.ofSeconds(60) : cacheTtl;
        timeout = timeout == null ? Duration.ofSeconds(10) : timeout;
    }

    public boolean configured() {
        return !isBlank(apiToken);
    }

    /** Enlace a la organizacion en la interfaz de Sentry. */
    public String webUrl() {
        return "https://" + organization + ".sentry.io";
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    @Override
    public String toString() {
        return "SentryTelemetryProperties[apiUrl=" + apiUrl + ", organization=" + organization
                + ", apiToken=" + (configured() ? "****" : "") + ", cacheTtl=" + cacheTtl
                + ", timeout=" + timeout + "]";
    }
}
