-- ============================================================
-- Identidad visual y estetica de marca por restaurante (CAL-180).
--
-- Agrega columnas para persistir las decisiones de marca del tenant:
-- color de acento (hue y chroma en modos claro y oscuro bajo OKLCH),
-- modo visual por defecto ('light' | 'dark'), tipografia de display
-- ('serif' | 'grotesk' | 'sans'), eslogan descriptivo y URLs de
-- logotipo y banner de portada para el menu QR.
--
-- Los defaults conservan la estetica terracota tradicional del sistema:
-- hue 34, chroma 0.13, hueDark 45, chromaDark 0.14, 'light', 'serif'.
--
-- tenants es plano de control (sin RLS). V11 ya concede a callejon9_app
-- UPDATE sobre la tabla; no hace falta ningun grant nuevo.
-- ============================================================

ALTER TABLE tenants
    ADD COLUMN brand_hue integer NOT NULL DEFAULT 34,
    ADD COLUMN brand_chroma double precision NOT NULL DEFAULT 0.130,
    ADD COLUMN brand_hue_dark integer NOT NULL DEFAULT 45,
    ADD COLUMN brand_chroma_dark double precision NOT NULL DEFAULT 0.140,
    ADD COLUMN theme_mode varchar(16) NOT NULL DEFAULT 'light',
    ADD COLUMN display_font varchar(32) NOT NULL DEFAULT 'serif',
    ADD COLUMN slogan varchar(200),
    ADD COLUMN logo_url varchar(512),
    ADD COLUMN banner_url varchar(512);

ALTER TABLE tenants
    ADD CONSTRAINT check_tenants_brand_hue CHECK (brand_hue >= 0 AND brand_hue <= 360),
    ADD CONSTRAINT check_tenants_brand_chroma CHECK (brand_chroma >= 0.0 AND brand_chroma <= 0.4),
    ADD CONSTRAINT check_tenants_brand_hue_dark CHECK (brand_hue_dark >= 0 AND brand_hue_dark <= 360),
    ADD CONSTRAINT check_tenants_brand_chroma_dark CHECK (brand_chroma_dark >= 0.0 AND brand_chroma_dark <= 0.4),
    ADD CONSTRAINT check_tenants_theme_mode CHECK (theme_mode IN ('light', 'dark')),
    ADD CONSTRAINT check_tenants_display_font CHECK (display_font IN ('serif', 'grotesk', 'sans'));

-- Migrar identidades conocidas de demo para mantener consistencia con el frontend historico
UPDATE tenants
SET brand_hue = 152, brand_hue_dark = 152, display_font = 'grotesk', theme_mode = 'light',
    slogan = 'Café de especialidad y comida fresca'
WHERE slug = 'cafeteria-norte';

UPDATE tenants
SET brand_hue = 225, brand_hue_dark = 225, display_font = 'sans', theme_mode = 'dark',
    slogan = 'Mariscos frescos y coctelería frente al mar'
WHERE slug = 'mariscos-la-perla';

UPDATE tenants
SET slogan = 'Cocina tradicional y cortes al carbón'
WHERE slug = 'el-callejon';
