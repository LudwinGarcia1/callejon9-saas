-- V24: División de cuenta por platillo (paid_quantity), modificadores/extras con costo por platillo,
-- pedidos Para Llevar (Pick-up) y Domicilio desde micro-sitio, y soporte de Menú Bilingüe (ES / EN).
-- Mantiene intactas las 17 tablas con RLS obligatorio.

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS paid_quantity integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS modifiers_json jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS modifier_groups_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS name_en varchar(160),
    ADD COLUMN IF NOT EXISTS description_en text;

ALTER TABLE categories
    ADD COLUMN IF NOT EXISTS name_en varchar(120);

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS order_type varchar(20) NOT NULL DEFAULT 'DINE_IN',
    ADD COLUMN IF NOT EXISTS customer_name varchar(120),
    ADD COLUMN IF NOT EXISTS customer_phone varchar(40),
    ADD COLUMN IF NOT EXISTS delivery_address varchar(300),
    ADD COLUMN IF NOT EXISTS pickup_notes varchar(300);

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS pickup_enabled boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS delivery_enabled boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS delivery_fee numeric(10,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS bilingual_menu_enabled boolean NOT NULL DEFAULT false;
