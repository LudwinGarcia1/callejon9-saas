-- V25: Bloque 2 — Operacion Inteligente
--   #5 Recetas / Escandallo + Descuento automatico de inventario + Auto-Agotado (86'd)
--   #6 Estaciones de preparacion en KDS (KITCHEN, BAR, DESSERTS, GRILL)
--   #7 Reservaciones en linea y Lista de Espera (Waitlist)
--
-- Mantiene intacto el contrato de 17 tablas con RLS forzado mediante columnas
-- append-only y JSONB sobre tablas existentes.

-- #5 Recetas y auto-agotado en platillos
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS recipe_ingredients_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS auto_disable_on_out_of_stock boolean NOT NULL DEFAULT false;

-- #6 Estaciones de preparacion en categorias y partidas de orden
ALTER TABLE categories
    ADD COLUMN IF NOT EXISTS prep_station varchar(24) NOT NULL DEFAULT 'KITCHEN';

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS prep_station varchar(24) NOT NULL DEFAULT 'KITCHEN';

-- #5 y #7 Configuracion operativa y agenda de reservaciones/waitlist en tenants
ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS auto_deduct_inventory boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS reservations_enabled boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS reservations_json jsonb NOT NULL DEFAULT '[]'::jsonb;
