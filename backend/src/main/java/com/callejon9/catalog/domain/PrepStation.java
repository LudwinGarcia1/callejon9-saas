package com.callejon9.catalog.domain;

/**
 * Estacion de preparacion en el KDS asignada a cada categoria de menu.
 * Permite enrutar bebidas a Barra, postres a Postres y cortes a Parrilla.
 */
public enum PrepStation {
    KITCHEN,
    BAR,
    DESSERTS,
    GRILL;

    public static PrepStation parseOrDefault(String raw) {
        if (raw == null || raw.isBlank()) {
            return KITCHEN;
        }
        try {
            return PrepStation.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return KITCHEN;
        }
    }
}
