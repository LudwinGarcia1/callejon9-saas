-- V23: Reglas operativas KDS/alertas sonoras, QR de reseñas en Google, moneda y propinas,
-- temas estacionales en 1 clic (sin sobrescribir la marca) y franjas horarias por categoría.

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS kitchen_warning_minutes integer NOT NULL DEFAULT 15,
    ADD COLUMN IF NOT EXISTS kitchen_critical_minutes integer NOT NULL DEFAULT 25,
    ADD COLUMN IF NOT EXISTS kitchen_sound_enabled boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS waiter_sound_enabled boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS google_reviews_url varchar(500),
    ADD COLUMN IF NOT EXISTS currency_code varchar(8) NOT NULL DEFAULT 'MXN',
    ADD COLUMN IF NOT EXISTS tip_presets varchar(64) NOT NULL DEFAULT '10,15,20',
    ADD COLUMN IF NOT EXISTS seasonal_theme varchar(32);

ALTER TABLE categories
    ADD COLUMN IF NOT EXISTS available_from varchar(5),
    ADD COLUMN IF NOT EXISTS available_until varchar(5);
