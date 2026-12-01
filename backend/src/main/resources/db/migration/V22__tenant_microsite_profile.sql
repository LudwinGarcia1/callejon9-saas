-- V22: Perfil de micro-sitio público para el restaurante (/m/[slug])
-- Permite configurar historia, horario de atención, dirección, ubicación en Google Maps y teléfono.

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS story_text text,
    ADD COLUMN IF NOT EXISTS opening_hours varchar(255),
    ADD COLUMN IF NOT EXISTS address varchar(255),
    ADD COLUMN IF NOT EXISTS google_maps_url varchar(500),
    ADD COLUMN IF NOT EXISTS phone_number varchar(64);
