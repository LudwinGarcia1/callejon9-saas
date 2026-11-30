package com.callejon9.platform.telemetry.service;

/** Falta SENTRY_API_TOKEN: el panel no puede leer la telemetria. Se traduce a 503. */
public class TelemetryNotConfiguredException extends RuntimeException {

    public TelemetryNotConfiguredException() {
        super("La telemetría no está configurada: falta el token de lectura de Sentry (SENTRY_API_TOKEN).");
    }
}
