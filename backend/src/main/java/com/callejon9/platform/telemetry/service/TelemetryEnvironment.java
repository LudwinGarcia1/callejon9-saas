package com.callejon9.platform.telemetry.service;

import java.util.Arrays;

/**
 * Entorno de Sentry a consultar. Produccion es lo que ven los restaurantes;
 * "todos" incluye ademas local y pruebas, util mientras hay poco trafico real.
 */
public enum TelemetryEnvironment {
    PRODUCTION("production", "production"),
    ALL("all", null);

    private final String code;
    private final String sentryName;

    TelemetryEnvironment(String code, String sentryName) {
        this.code = code;
        this.sentryName = sentryName;
    }

    public String code() {
        return code;
    }

    /** Nombre del entorno en Sentry; null si no se filtra. */
    public String sentryName() {
        return sentryName;
    }

    public static TelemetryEnvironment fromCode(String code) {
        return Arrays.stream(values())
                .filter(environment -> environment.code.equals(code))
                .findFirst()
                .orElseThrow(() -> new InvalidTelemetryFilterException(
                        "Entorno no admitido. Usa production o all."));
    }
}
