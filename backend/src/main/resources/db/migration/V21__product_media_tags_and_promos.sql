-- Fotos reales, etiquetas gastronomicas y precio anterior (ofertas) por platillo.
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS image_url      TEXT,
    ADD COLUMN IF NOT EXISTS original_price NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS featured       BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS spicy          BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS vegetarian     BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS gluten_free    BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_new         BOOLEAN NOT NULL DEFAULT FALSE;
