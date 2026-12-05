package com.callejon9.platform.tenant.domain;

import com.callejon9.marketing.domain.LoyaltyMember;
import com.callejon9.marketing.domain.TenantCoupon;
import com.callejon9.reservation.domain.TenantReservation;
import com.callejon9.shared.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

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
    public static final int DEFAULT_KITCHEN_WARNING_MINUTES = 15;
    public static final int DEFAULT_KITCHEN_CRITICAL_MINUTES = 25;
    public static final String DEFAULT_CURRENCY_CODE = "MXN";
    public static final String DEFAULT_TIP_PRESETS = "10,15,20";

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

    /** Minutos desde el envío a cocina para marcar una comanda en amarillo (alerta). */
    @Column(name = "kitchen_warning_minutes", nullable = false)
    @Builder.Default
    private int kitchenWarningMinutes = DEFAULT_KITCHEN_WARNING_MINUTES;

    /** Minutos desde el envío a cocina para marcar una comanda en rojo (crítica). */
    @Column(name = "kitchen_critical_minutes", nullable = false)
    @Builder.Default
    private int kitchenCriticalMinutes = DEFAULT_KITCHEN_CRITICAL_MINUTES;

    /** Si el KDS emite alerta sonora cuando entra una comanda nueva. */
    @Column(name = "kitchen_sound_enabled", nullable = false)
    @Builder.Default
    private boolean kitchenSoundEnabled = true;

    /** Si la pantalla de meseros emite alerta sonora cuando llama una mesa. */
    @Column(name = "waiter_sound_enabled", nullable = false)
    @Builder.Default
    private boolean waiterSoundEnabled = true;

    /** Enlace directo de Reseñas en Google Maps para ticket térmico 80mm y Menú QR. */
    @Column(name = "google_reviews_url", length = 500)
    private String googleReviewsUrl;

    /** Moneda operativa del negocio: MXN, USD, COP o EUR. */
    @Column(name = "currency_code", nullable = false, length = 8)
    @Builder.Default
    private String currencyCode = DEFAULT_CURRENCY_CODE;

    /** Porcentajes de propina sugerida separados por coma, ej. "10,15,20". */
    @Column(name = "tip_presets", nullable = false, length = 64)
    @Builder.Default
    private String tipPresets = DEFAULT_TIP_PRESETS;

    /** Tema estacional temporal (NAVIDAD, SAN_VALENTIN, DIA_DE_MUERTOS, HALLOWEEN, FIESTAS_PATRIAS) o null. */
    @Column(name = "seasonal_theme", length = 32)
    private String seasonalTheme;

    /** Permite pedidos Para Llevar (Pick-up) desde el micro-sitio publico (/m/[slug]). */
    @Column(name = "pickup_enabled", nullable = false)
    @Builder.Default
    private boolean pickupEnabled = true;

    /** Permite pedidos a Domicilio desde el micro-sitio publico (/m/[slug]). */
    @Column(name = "delivery_enabled", nullable = false)
    @Builder.Default
    private boolean deliveryEnabled = false;

    /** Costo de envio aplicado a pedidos a domicilio desde el micro-sitio. */
    @Column(name = "delivery_fee", nullable = false)
    @Builder.Default
    private BigDecimal deliveryFee = BigDecimal.ZERO;

    /** Activa el conmutador bilingue ES / EN en el Menu QR y Micro-sitio. */
    @Column(name = "bilingual_menu_enabled", nullable = false)
    @Builder.Default
    private boolean bilingualMenuEnabled = false;

    /** Descuenta automaticamente insumos de inventario por receta al cobrar una venta. */
    @Column(name = "auto_deduct_inventory", nullable = false)
    @Builder.Default
    private boolean autoDeductInventory = true;

    /** Habilita el flujo de reservaciones en linea y lista de espera en /m/[slug]. */
    @Column(name = "reservations_enabled", nullable = false)
    @Builder.Default
    private boolean reservationsEnabled = true;

    /** Agenda de reservaciones en linea y lista de espera (Waitlist) aislada por tenant. */
    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "reservations_json", nullable = false, columnDefinition = "jsonb")
    private List<TenantReservation> reservations = List.of();

    /** Cupones de descuento y promociones programadas aisladas por tenant. */
    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "coupons_json", nullable = false, columnDefinition = "jsonb")
    private List<TenantCoupon> coupons = List.of();

    /** Programa de lealtad / tarjeta de sellos digital activo para clientes. */
    @Column(name = "loyalty_enabled", nullable = false)
    @Builder.Default
    private boolean loyaltyEnabled = true;

    /** Cantidad de visitas/sellos requeridos para desbloquear un premio. */
    @Column(name = "loyalty_stamps_target", nullable = false)
    @Builder.Default
    private int loyaltyStampsTarget = 6;

    /** Descripcion del premio al completar la tarjeta de sellos. */
    @Column(name = "loyalty_reward_title", nullable = false, length = 200)
    @Builder.Default
    private String loyaltyRewardTitle = "Postre o bebida de cortesía";

    /** Consumo minimo para acumular un sello en una visita. */
    @Column(name = "loyalty_min_spend", nullable = false)
    @Builder.Default
    private BigDecimal loyaltyMinSpend = BigDecimal.ZERO;

    /** Tarjetas de sellos digitales de clientes frecuentes aisladas por tenant. */
    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "loyalty_members_json", nullable = false, columnDefinition = "jsonb")
    private List<LoyaltyMember> loyaltyMembers = List.of();
}
