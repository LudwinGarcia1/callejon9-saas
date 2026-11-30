-- =====================================================================
-- V18: Personalizacion visual avanzada por restaurante (CAL-181)
--
-- Incorpora arquetipos de layout del menu (grid de 2 cols, editorial con
-- fotografia panoramica o lista tradicional bistro), geometria de esquinas
-- (organico 24px, clasico 10px o recto vanguardista 2px) y atmosfera de fondo
-- (neutro, papel artesanal calido u obsidiana nocturna).
-- =====================================================================

ALTER TABLE tenants
    ADD COLUMN menu_layout text NOT NULL DEFAULT 'grid',
    ADD COLUMN corner_radius text NOT NULL DEFAULT 'organic',
    ADD COLUMN surface_mood text NOT NULL DEFAULT 'neutral';

ALTER TABLE tenants
    ADD CONSTRAINT chk_tenants_menu_layout
        CHECK (menu_layout IN ('grid', 'editorial', 'bistro')),
    ADD CONSTRAINT chk_tenants_corner_radius
        CHECK (corner_radius IN ('organic', 'classic', 'sharp')),
    ADD CONSTRAINT chk_tenants_surface_mood
        CHECK (surface_mood IN ('neutral', 'warm_paper', 'obsidian'));

COMMENT ON COLUMN tenants.menu_layout IS 'Arquetipo de presentacion de la carta: grid, editorial o bistro';
COMMENT ON COLUMN tenants.corner_radius IS 'Estilo de contornos del sistema: organic (24px), classic (10px) o sharp (2px)';
COMMENT ON COLUMN tenants.surface_mood IS 'Atmosfera del fondo: neutral, warm_paper (lino/kraft artesanal) u obsidian (negro azabache)';
