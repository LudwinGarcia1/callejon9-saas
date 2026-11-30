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
}
