-- =====================================================================
-- V19: Soporte para imagenes en alta definicion y data URLs en marca (CAL-181)
--
-- Amplia logo_url y banner_url de varchar(512) a text para permitir tanto URLs
-- remotas como data URLs base64 optimizadas en cliente (< 2MB).
-- =====================================================================

ALTER TABLE tenants
    ALTER COLUMN logo_url TYPE text,
    ALTER COLUMN banner_url TYPE text;

COMMENT ON COLUMN tenants.logo_url IS 'URL o data URL en base64 del logotipo oficial del restaurante';
COMMENT ON COLUMN tenants.banner_url IS 'URL o data URL en base64 de la portada gastronómica para la carta digital';
