package com.callejon9.platform.telemetry.service;

import java.util.Arrays;

/** Ventanas que ofrece el panel, con el intervalo de cada punto de la serie. */
public enum TelemetryPeriod {
    LAST_24_HOURS("24h", "1h"),
    LAST_7_DAYS("7d", "6h"),
    LAST_30_DAYS("30d", "1d");

    private final String code;
    private final String interval;

    TelemetryPeriod(String code, String interval) {
        this.code = code;
        this.interval = interval;
    }

    public String code() {
        return code;
    }

    public String interval() {
        return interval;
    }

    public static TelemetryPeriod fromCode(String code) {
        return Arrays.stream(values())
                .filter(period -> period.code.equals(code))
                .findFirst()
                .orElseThrow(() -> new InvalidTelemetryFilterException(
                        "Periodo no admitido. Usa 24h, 7d o 30d."));
    }
}
