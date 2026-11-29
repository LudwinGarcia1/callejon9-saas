-- ============================================================
-- V17: marcas «Vegetariano» y «Picante» por producto.
--
-- Los filtros del menu QR filtraban por marcas que el catalogo no traia,
-- asi que nunca mostraban platillos. El administrador las marca al crear o
-- editar el producto; los productos existentes quedan sin marcar.
-- «Popular» no se guarda: se calcula con las ventas.
--
-- Columnas nuevas de una tabla con RLS: la politica de products filtra por
-- fila (tenant_id) y los GRANT de V4 son por tabla, asi que cubren estas
-- columnas sin cambios.
-- ============================================================

ALTER TABLE products
    ADD COLUMN vegetarian boolean NOT NULL DEFAULT false,
    ADD COLUMN spicy      boolean NOT NULL DEFAULT false;
