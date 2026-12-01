-- =====================================================================
-- V20: Personalización total de marca: nuevas tipografías, tickets y banner QR
--
-- Amplía la lista de tipografías permitidas (playfair, outfit, cinzel) y
-- añade soporte para personalización de tickets térmicos (despedida, wifi, RFC)
-- y promociones en vivo en el menú comensal (banner promocional, redes).
-- =====================================================================

ALTER TABLE tenants
    DROP CONSTRAINT IF EXISTS check_tenants_display_font;

ALTER TABLE tenants
    ADD CONSTRAINT check_tenants_display_font
        CHECK (display_font IN ('serif', 'grotesk', 'sans', 'playfair', 'outfit', 'cinzel'));

ALTER TABLE tenants
    ADD COLUMN IF NOT EXISTS ticket_footer_message text,
    ADD COLUMN IF NOT EXISTS wifi_ssid varchar(128),
    ADD COLUMN IF NOT EXISTS wifi_password varchar(128),
    ADD COLUMN IF NOT EXISTS tax_id varchar(64),
    ADD COLUMN IF NOT EXISTS promo_banner_text varchar(255),
    ADD COLUMN IF NOT EXISTS instagram_handle varchar(128),
    ADD COLUMN IF NOT EXISTS whatsapp_number varchar(64);

COMMENT ON COLUMN tenants.ticket_footer_message IS 'Mensaje de despedida personalizado al pie del ticket de cobro';
COMMENT ON COLUMN tenants.wifi_ssid IS 'Nombre de la red Wi-Fi para clientes';
COMMENT ON COLUMN tenants.wifi_password IS 'Contraseña de la red Wi-Fi para clientes';
COMMENT ON COLUMN tenants.tax_id IS 'Identificación fiscal del establecimiento (RFC / NIT / CIF)';
COMMENT ON COLUMN tenants.promo_banner_text IS 'Texto de aviso o promoción destacada en la cabecera del menú QR';
COMMENT ON COLUMN tenants.instagram_handle IS 'Usuario o enlace de Instagram del restaurante';
COMMENT ON COLUMN tenants.whatsapp_number IS 'Número de WhatsApp de atención del restaurante';
