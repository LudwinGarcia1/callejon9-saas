package com.callejon9.platform.tenant.domain;

import com.callejon9.shared.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "tenants")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Tenant extends BaseEntity {

    public static final String DEFAULT_TIMEZONE = "America/Mexico_City";
    public static final int DEFAULT_BRAND_HUE = 34;
    public static final double DEFAULT_BRAND_CHROMA = 0.13;
    public static final int DEFAULT_BRAND_HUE_DARK = 45;
    public static final double DEFAULT_BRAND_CHROMA_DARK = 0.14;
    public static final String DEFAULT_THEME_MODE = "light";
    public static final String DEFAULT_DISPLAY_FONT = "serif";
    public static final String DEFAULT_MENU_LAYOUT = "grid";
    public static final String DEFAULT_CORNER_RADIUS = "organic";
    public static final String DEFAULT_SURFACE_MOOD = "neutral";

    @Column(nullable = false, length = 160)
    private String name;

    @Column(nullable = false, unique = true, length = 80)
    private String slug;

    @Column(nullable = false)
    private boolean active;

    /**
     * ID IANA de la zona en la que el restaurante corta sus dias de venta
     * (ver {@link com.callejon9.shared.time.BusinessCalendar}). Debe coincidir
     * con el default de la columna en V15.
     */
    @Column(nullable = false, length = 64)
    @Builder.Default
    private String timezone = DEFAULT_TIMEZONE;

    /** Tono de acento en modo claro (0-360) bajo OKLCH. */
    @Column(name = "brand_hue", nullable = false)
    @Builder.Default
    private int brandHue = DEFAULT_BRAND_HUE;

    /** Croma de acento en modo claro (0.0-0.4). */
    @Column(name = "brand_chroma", nullable = false)
    @Builder.Default
    private double brandChroma = DEFAULT_BRAND_CHROMA;

    /** Tono de acento en modo oscuro (0-360) bajo OKLCH. */
    @Column(name = "brand_hue_dark", nullable = false)
    @Builder.Default
    private int brandHueDark = DEFAULT_BRAND_HUE_DARK;

    /** Croma de acento en modo oscuro (0.0-0.4). */
    @Column(name = "brand_chroma_dark", nullable = false)
    @Builder.Default
    private double brandChromaDark = DEFAULT_BRAND_CHROMA_DARK;

    /** Modo preferido del restaurante: 'light' o 'dark'. */
    @Column(name = "theme_mode", nullable = false, length = 16)
    @Builder.Default
    private String themeMode = DEFAULT_THEME_MODE;

    /** Tipografia de encabezados: 'serif', 'grotesk' o 'sans'. */
    @Column(name = "display_font", nullable = false, length = 32)
    @Builder.Default
    private String displayFont = DEFAULT_DISPLAY_FONT;

    /** Arquetipo de presentacion del menu: 'grid', 'editorial' o 'bistro'. */
    @Column(name = "menu_layout", nullable = false, length = 32)
    @Builder.Default
    private String menuLayout = DEFAULT_MENU_LAYOUT;

    /** Estilo de contornos: 'organic', 'classic' o 'sharp'. */
    @Column(name = "corner_radius", nullable = false, length = 32)
    @Builder.Default
    private String cornerRadius = DEFAULT_CORNER_RADIUS;

    /** Atmosfera de fondo: 'neutral', 'warm_paper' u 'obsidian'. */
    @Column(name = "surface_mood", nullable = false, length = 32)
    @Builder.Default
    private String surfaceMood = DEFAULT_SURFACE_MOOD;

    /** Eslogan o frase representativa del restaurante para comensales. */
    @Column(length = 200)
    private String slogan;

    /** URL o data-uri del logotipo oficial del restaurante. */
    @Column(name = "logo_url", columnDefinition = "text")
    private String logoUrl;

    /** URL o data-uri de la imagen de portada/banner para el menu digital QR. */
    @Column(name = "banner_url", columnDefinition = "text")
    private String bannerUrl;

    /** Mensaje de despedida personalizado al pie del ticket de cobro. */
    @Column(name = "ticket_footer_message", columnDefinition = "text")
    private String ticketFooterMessage;

    /** Nombre de la red Wi-Fi para clientes. */
    @Column(name = "wifi_ssid", length = 128)
    private String wifiSsid;

    /** Contraseña de la red Wi-Fi para clientes. */
    @Column(name = "wifi_password", length = 128)
    private String wifiPassword;

    /** Identificación fiscal del establecimiento (RFC / NIT / CIF). */
    @Column(name = "tax_id", length = 64)
    private String taxId;

    /** Texto de aviso o promoción destacada en la cabecera del menú QR. */
    @Column(name = "promo_banner_text", length = 255)
    private String promoBannerText;

    /** Usuario o enlace de Instagram del restaurante. */
    @Column(name = "instagram_handle", length = 128)
    private String instagramHandle;

    /** Número de WhatsApp de atención del restaurante. */
    @Column(name = "whatsapp_number", length = 64)
    private String whatsappNumber;

    /** Historia o texto de bienvenida para el micro-sitio público (/m/[slug]). */
    @Column(name = "story_text", columnDefinition = "text")
    private String storyText;

    /** Horario de atención visible al público (ej. Mar-Dom 13:00 a 23:00). */
    @Column(name = "opening_hours", length = 255)
    private String openingHours;

    /** Dirección física del restaurante. */
    @Column(name = "address", length = 255)
    private String address;

    /** Enlace directo a Google Maps ("Cómo llegar"). */
    @Column(name = "google_maps_url", length = 500)
    private String googleMapsUrl;

    /** Teléfono de contacto o reservaciones del restaurante. */
    @Column(name = "phone_number", length = 64)
    private String phoneNumber;
}
