package com.callejon9.platform.telemetry.service;

/** Periodo o entorno fuera de los valores admitidos. Se traduce a 400. */
public class InvalidTelemetryFilterException extends RuntimeException {

    public InvalidTelemetryFilterException(String message) {
        super(message);
    }
}
