-- V26: Bloque 3 — Retencion y Marketing
--   #8 Cupones de descuento y promociones programadas
--   #9 Programa de Lealtad / Tarjeta de Sellos Digital (sin app)
--
-- Mantiene intacto el contrato de 17 tablas con RLS forzado mediante columnas
-- append-only y JSONB sobre tablas existentes.

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS coupons_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS loyalty_enabled boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS loyalty_stamps_target integer NOT NULL DEFAULT 6,
    ADD COLUMN IF NOT EXISTS loyalty_reward_title varchar(200) NOT NULL DEFAULT 'Postre o bebida de cortesía',
    ADD COLUMN IF NOT EXISTS loyalty_min_spend numeric(10,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS loyalty_members_json jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS coupon_code varchar(40),
    ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2) NOT NULL DEFAULT 0.00;

ALTER TABLE sales
    ADD COLUMN IF NOT EXISTS coupon_code varchar(40),
    ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2) NOT NULL DEFAULT 0.00;

ALTER TABLE tickets
    ADD COLUMN IF NOT EXISTS coupon_code varchar(40),
    ADD COLUMN IF NOT EXISTS discount_amount numeric(10,2) NOT NULL DEFAULT 0.00;
