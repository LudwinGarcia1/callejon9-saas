-- ============================================================
-- Seguimiento del pedido para el comensal y tiempos reales de cocina.
--
-- order_items solo guardaba ordered_at: no se sabia cuando un platillo
-- empezo a prepararse, quedo listo o se entrego. Sin esos tiempos no hay
-- forma de estimar cuanto tardara un pedido. Las columnas nuevas se llenan
-- al avanzar el estado en cocina (KitchenService); las filas anteriores
-- quedan en NULL y no cuentan para la estimacion.
--
-- orders.tracking_token es el identificador publico con el que el comensal
-- consulta su pedido desde el menu QR, sin sesion. Es un UUID aleatorio
-- (122 bits): no se puede adivinar ni enumerar, y no revela el id interno.
-- La consulta publica resuelve el restaurante por su slug y lee la orden
-- con ese tenant publicado, asi que RLS sigue siendo la frontera.
-- ============================================================

ALTER TABLE order_items
    ADD COLUMN preparing_at timestamptz,
    ADD COLUMN ready_at     timestamptz,
    ADD COLUMN delivered_at timestamptz;

ALTER TABLE orders
    ADD COLUMN tracking_token uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX orders_tracking_token_key ON orders (tracking_token);

-- La estimacion lee platillos listos recientes por producto.
CREATE INDEX order_items_ready_history_idx
    ON order_items (tenant_id, product_id, ready_at)
    WHERE ready_at IS NOT NULL;
