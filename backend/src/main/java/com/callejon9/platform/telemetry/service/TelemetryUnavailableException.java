package com.callejon9.platform.telemetry.service;

/** Sentry no respondio o respondio con error. Se traduce a 502. */
public class TelemetryUnavailableException extends RuntimeException {

    public TelemetryUnavailableException(Throwable cause) {
        super("Sentry no respondió. Intenta de nuevo en unos minutos.", cause);
    }
}
