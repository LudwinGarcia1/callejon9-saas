import type { CSSProperties } from "react";
import type { CurrencyCode, SeasonalThemeId } from "./types";

/**
 * Identidad visual de un restaurante. Son las decisiones que un tenant
 * puede tomar sobre la apariencia del sistema; todo lo demas —escala
 * tipografica, espaciado, jerarquia, radios— es del sistema, asi que ninguna
 * combinacion puede romper la lectura ni la accesibilidad.
 *
 * Del color se guarda el *hue* y su chroma (bajo espacio OKLCH): el sistema
 * deriva las dos luminancias (L 0.52 en claro, L 0.72 en oscuro) desde
 * `globals.css`, y asi el par claro/oscuro nunca queda descoordinado.
 */
export interface TenantIdentity {
  /** Hue del acento en modo claro (0-360). */
  hue: number;
  chroma: number;
  /** Hue del acento en modo oscuro; suele ir unos grados mas calido. */
  hueDark: number;
  chromaDark: number;
  /** Preferencia del restaurante. Caja y cocina van en oscuro pase lo que pase. */
  mode: "light" | "dark";
  displayFont: DisplayFont;
  /** Arquetipo de presentacion de la carta: grid de 2 cols, editorial panoramico o carta bistro compacta. */
  menuLayout: MenuLayout;
  /** Geometria de contornos: organic (24px), classic (12px) o sharp (4px). */
  cornerRadius: CornerRadius;
  /** Atmosfera del lienzo: neutral, warm_paper (lino artesanal) u obsidian (negro profundo). */
  surfaceMood: SurfaceMood;
  /** Eslogan comercial o descripcion breve del restaurante. */
  slogan?: string | null;
  /** URL del logotipo oficial. */
  logoUrl?: string | null;
  /** URL del banner de portada para el menu QR del comensal. */
  bannerUrl?: string | null;
  /** Mensaje de despedida personalizado al pie del ticket de cobro. */
  ticketFooterMessage?: string | null;
  /** Nombre de la red Wi-Fi para clientes. */
  wifiSsid?: string | null;
  /** Contraseña de la red Wi-Fi para clientes. */
  wifiPassword?: string | null;
  /** Identificación fiscal del establecimiento (RFC / NIT / CIF). */
  taxId?: string | null;
  /** Texto de aviso o promoción destacada en la cabecera del menú QR. */
  promoBannerText?: string | null;
  /** Usuario o enlace de Instagram del restaurante. */
  instagramHandle?: string | null;
  /** Número de WhatsApp de atención del restaurante. */
  whatsappNumber?: string | null;
  /** Historia o bienvenida editorial para el micro-sitio público (/m/[slug]). */
  storyText?: string | null;
  /** Horario de atención del restaurante. */
  openingHours?: string | null;
  /** Dirección física del restaurante. */
  address?: string | null;
  /** Enlace a Google Maps ("Cómo llegar"). */
  googleMapsUrl?: string | null;
  /** Teléfono de contacto o reservaciones. */
  phoneNumber?: string | null;
  /** Enlace directo de Reseñas en Google Maps. */
  googleReviewsUrl?: string | null;
  /** Moneda operativa del negocio (MXN, USD, COP, EUR). */
  currencyCode?: CurrencyCode;
  /** Porcentajes sugeridos de propina separados por coma. */
  tipPresets?: string | null;
  /** Tema estacional temporal (sin sobrescribir la marca guardada). */
  seasonalTheme?: SeasonalThemeId | null;
}

/** Lista cerrada de tipografias de display permitidas. */
export type DisplayFont = "serif" | "grotesk" | "sans" | "playfair" | "outfit" | "cinzel";

/** Arquetipos de exhibicion de la carta comensal. */
export type MenuLayout = "grid" | "editorial" | "bistro";

/** Radios de contorno del sistema. */
export type CornerRadius = "organic" | "classic" | "sharp";

/** Atmosfera del fondo y textura de la sala. */
export type SurfaceMood = "neutral" | "warm_paper" | "obsidian";

export const DISPLAY_FONT_STACK: Record<DisplayFont, string> = {
  serif: "var(--font-instrument-serif), Georgia, serif",
  playfair: "var(--font-playfair), 'Playfair Display', Georgia, serif",
  grotesk: "var(--font-space-grotesk), system-ui, sans-serif",
  outfit: "var(--font-outfit), 'Outfit', system-ui, sans-serif",
  cinzel: "var(--font-cinzel), 'Cinzel', Georgia, serif",
  sans: "var(--font-geist-sans), system-ui, sans-serif",
};

export interface DisplayFontMeta {
  id: DisplayFont;
  name: string;
  category: string;
  description: string;
  sample: string;
}

export const DISPLAY_FONTS_CATALOG: DisplayFontMeta[] = [
  {
    id: "serif",
    name: "Instrument Serif",
    category: "Editorial & Bistró",
    description: "Elegante y literaria. Ideal para bistros, cocina de autor y pastas.",
    sample: "Arte & Sabor",
  },
  {
    id: "playfair",
    name: "Playfair Display",
    category: "Tradición Majestuosa",
    description: "Imponente y refinada. Perfecta para cortes finos, asadores y cavas.",
    sample: "Cortes Finos",
  },
  {
    id: "grotesk",
    name: "Space Grotesk",
    category: "Urbana & Moderna",
    description: "Geométrica con carácter técnico. Smash burgers, breweries y tacos.",
    sample: "Urban Burger",
  },
  {
    id: "outfit",
    name: "Outfit",
    category: "Juvenil & Fresca",
    description: "Limpia y amigable. Cafeterías de especialidad, brunch y repostería.",
    sample: "Café & Brunch",
  },
  {
    id: "cinzel",
    name: "Cinzel",
    category: "Romana Imperial",
    description: "Clásica en mayúsculas. Alta cocina mediterránea y marisquerías.",
    sample: "ALTA COCINA",
  },
  {
    id: "sans",
    name: "Geist Sans",
    category: "Minimalista",
    description: "Neutra y vanguardista. Sushi bars y alta gastronomía conceptual.",
    sample: "Omakase Bar",
  },
];

export const CORNER_RADIUS_PX: Record<CornerRadius, string> = {
  organic: "1.5rem",   // 24px - amigable, brunch, cafeteria
  classic: "0.75rem",  // 12px - sobrio, restaurante formal
  sharp: "0.25rem",    // 4px - moderno, industrial, brewery
};

export interface BannerPreset {
  id: string;
  name: string;
  category: string;
  url: string;
}

/** Coleccion curada de portadas gastronomicas profesionales listas para usar en 1 clic. */
export const CURATED_BANNER_PRESETS: BannerPreset[] = [
  {
    id: "parrilla",
    name: "Cortes & Brasas",
    category: "Parrilla / Carnes",
    url: "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "pizzeria",
    name: "Horno de Leña",
    category: "Pizza & Pasta",
    url: "https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "sushi",
    name: "Barra Nikkei",
    category: "Sushi & Asiática",
    url: "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "cafe",
    name: "Cafetería & Panadería",
    category: "Café & Desayunos",
    url: "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "cocteleria",
    name: "Mixología & Bar",
    category: "Cocteles & Bar",
    url: "https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "tacos",
    name: "Tacos & Antojitos",
    category: "Mexicana Urbana",
    url: "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "hamburguesa",
    name: "Smash Burgers",
    category: "Casual & Burgers",
    url: "https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=1200&q=80",
  },
  {
    id: "mariscos",
    name: "Mariscos Costeros",
    category: "Mariscos",
    url: "https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=1200&q=80",
  },
];

/** Terracota, claro, Instrument Serif: la identidad del sistema sin personalizar. */
export const DEFAULT_IDENTITY: TenantIdentity = {
  hue: 34,
  chroma: 0.13,
  hueDark: 45,
  chromaDark: 0.14,
  mode: "light",
  displayFont: "serif",
  menuLayout: "grid",
  cornerRadius: "organic",
  surfaceMood: "neutral",
  slogan: null,
  logoUrl: null,
  bannerUrl: null,
  ticketFooterMessage: null,
  wifiSsid: null,
  wifiPassword: null,
  taxId: null,
  promoBannerText: null,
  instagramHandle: null,
  whatsappNumber: null,
  storyText: null,
  openingHours: null,
  address: null,
  googleMapsUrl: null,
  phoneNumber: null,
  googleReviewsUrl: null,
  currencyCode: "MXN",
  tipPresets: "10,15,20",
  seasonalTheme: null,
};

/**
 * Identidades conocidas por slug para fallback offline o migracion.
 */
const IDENTITY_BY_SLUG: Record<string, Partial<TenantIdentity>> = {
  "el-callejon": {
    hue: 34,
    hueDark: 45,
    displayFont: "serif",
    mode: "light",
    slogan: "Cocina tradicional y cortes al carbón",
  },
  "cafeteria-norte": {
    hue: 152,
    hueDark: 152,
    displayFont: "grotesk",
    mode: "light",
    slogan: "Café de especialidad y comida fresca",
  },
  "mariscos-la-perla": {
    hue: 225,
    hueDark: 225,
    displayFont: "sans",
    mode: "dark",
    slogan: "Mariscos frescos y coctelería frente al mar",
  },
};

/** Preset estetico curado con armonia cromatica y tipografica garantizada. */
export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  category: string;
  identity: TenantIdentity;
  previewColor: string;
}

export const THEME_PRESETS: ReadonlyArray<ThemePreset> = [
  {
    id: "terracota",
    name: "Terracota Tradicional",
    description: "Cálido y artesanal. Ideal para comida tradicional, asadores, cortes y cantinas.",
    category: "Tradicional",
    identity: {
      hue: 34,
      chroma: 0.13,
      hueDark: 45,
      chromaDark: 0.14,
      mode: "light",
      displayFont: "serif",
      menuLayout: "grid",
      cornerRadius: "classic",
      surfaceMood: "neutral",
      slogan: null,
      logoUrl: null,
      bannerUrl: null,
    },
    previewColor: "#c86d3b",
  },
  {
    id: "bistro",
    name: "Bistro & Botánico",
    description: "Fresco, orgánico y vibrante. Perfecto para cafeterías, ensaladas y comida saludable.",
    category: "Fresco",
    identity: {
      hue: 152,
      chroma: 0.14,
      hueDark: 152,
      chromaDark: 0.16,
      mode: "light",
      displayFont: "grotesk",
      menuLayout: "bistro",
      cornerRadius: "organic",
      surfaceMood: "warm_paper",
      slogan: null,
      logoUrl: null,
      bannerUrl: null,
    },
    previewColor: "#2d8a63",
  },
  {
    id: "marino",
    name: "Marino & Océano",
    description: "Azul profundo y sereno. Excelente para marisquerías, cevicherías y cocina costera.",
    category: "Costero",
    identity: {
      hue: 225,
      chroma: 0.14,
      hueDark: 225,
      chromaDark: 0.16,
      mode: "dark",
      displayFont: "sans",
      menuLayout: "editorial",
      cornerRadius: "classic",
      surfaceMood: "obsidian",
      slogan: null,
      logoUrl: null,
      bannerUrl: null,
    },
    previewColor: "#2b6cb0",
  },
  {
    id: "borgona",
    name: "Borgoña & Vinoteca",
    description: "Elegante y refinado. Restaurantes italianos, pastas, cortes finos y cavas.",
    category: "Alta Cocina",
    identity: {
      hue: 14,
      chroma: 0.16,
      hueDark: 20,
      chromaDark: 0.18,
      mode: "light",
      displayFont: "serif",
      menuLayout: "editorial",
      cornerRadius: "classic",
      surfaceMood: "neutral",
      slogan: null,
      logoUrl: null,
      bannerUrl: null,
    },
    previewColor: "#8b263e",
  },
  {
    id: "dorado",
    name: "Dorado Nocturno",
    description: "Alto contraste y sofisticación nocturna. Coctelerías, bares, pubs y speakeasies.",
    category: "Nocturno",
    identity: {
      hue: 75,
      chroma: 0.15,
      hueDark: 75,
      chromaDark: 0.17,
      mode: "dark",
      displayFont: "grotesk",
      menuLayout: "bistro",
      cornerRadius: "organic",
      surfaceMood: "warm_paper",
      slogan: null,
      logoUrl: null,
      bannerUrl: null,
    },
    previewColor: "#bfa134",
  },
  {
    id: "sunset",
    name: "Puesta de Sol & Cítrico",
    description: "Energético, alegre y contemporáneo. Tacos gourmet, brunch, smash burgers y postres.",
    category: "Casual",
    identity: {
      hue: 48,
      chroma: 0.16,
      hueDark: 50,
      chromaDark: 0.18,
      mode: "light",
      displayFont: "sans",
      menuLayout: "grid",
      cornerRadius: "organic",
      surfaceMood: "neutral",
      slogan: null,
      logoUrl: null,
      bannerUrl: null,
    },
    previewColor: "#d97706",
  },
  {
    id: "carbon",
    name: "Carbón Minimalista",
    description: "Monocromático, sobrio y moderno. Cocina de autor, sushi bar y cafés de especialidad.",
    category: "Minimalista",
    identity: {
      hue: 280,
      chroma: 0.04,
      hueDark: 280,
      chromaDark: 0.05,
      mode: "dark",
      displayFont: "grotesk",
      menuLayout: "editorial",
      cornerRadius: "sharp",
      surfaceMood: "obsidian",
      slogan: null,
      logoUrl: null,
      bannerUrl: null,
    },
    previewColor: "#47474f",
  },
];

/** Tipo de origen polimorfico para resolver la identidad. */
export type IdentitySource =
  | string
  | {
      slug?: string;
      brandHue?: number;
      brandChroma?: number;
      brandHueDark?: number;
      brandChromaDark?: number;
      themeMode?: "light" | "dark";
      displayFont?: DisplayFont;
      menuLayout?: MenuLayout;
      cornerRadius?: CornerRadius;
      surfaceMood?: SurfaceMood;
      hue?: number;
      chroma?: number;
      hueDark?: number;
      chromaDark?: number;
      mode?: "light" | "dark";
      slogan?: string | null;
      logoUrl?: string | null;
      bannerUrl?: string | null;
      ticketFooterMessage?: string | null;
      wifiSsid?: string | null;
      wifiPassword?: string | null;
      taxId?: string | null;
      promoBannerText?: string | null;
      instagramHandle?: string | null;
      whatsappNumber?: string | null;
      storyText?: string | null;
      openingHours?: string | null;
      address?: string | null;
      googleMapsUrl?: string | null;
      phoneNumber?: string | null;
      googleReviewsUrl?: string | null;
      currencyCode?: CurrencyCode | null;
      tipPresets?: string | null;
      seasonalTheme?: SeasonalThemeId | null;
    }
  | null
  | undefined;

/**
 * Identidad de un restaurante resuelta a partir de un slug, o directamente
 * de los datos de sesion, configuracion o catalogo publico del backend.
 */
export function resolveIdentity(source: IdentitySource): TenantIdentity {
  if (!source) {
    return DEFAULT_IDENTITY;
  }

  if (typeof source === "string") {
    return { ...DEFAULT_IDENTITY, ...IDENTITY_BY_SLUG[source] };
  }

  const slugFallback = source.slug ? IDENTITY_BY_SLUG[source.slug] : undefined;

  const hue = source.brandHue ?? source.hue ?? slugFallback?.hue ?? DEFAULT_IDENTITY.hue;
  const chroma = source.brandChroma ?? source.chroma ?? slugFallback?.chroma ?? DEFAULT_IDENTITY.chroma;
  const hueDark = source.brandHueDark ?? source.hueDark ?? slugFallback?.hueDark ?? DEFAULT_IDENTITY.hueDark;
  const chromaDark = source.brandChromaDark ?? source.chromaDark ?? slugFallback?.chromaDark ?? DEFAULT_IDENTITY.chromaDark;
  const mode = (source.themeMode ?? source.mode ?? slugFallback?.mode ?? DEFAULT_IDENTITY.mode) === "dark" ? "dark" : "light";
  const displayFont = (source.displayFont ?? slugFallback?.displayFont ?? DEFAULT_IDENTITY.displayFont) as DisplayFont;
  const menuLayout = (source.menuLayout ?? slugFallback?.menuLayout ?? DEFAULT_IDENTITY.menuLayout) as MenuLayout;
  const cornerRadius = (source.cornerRadius ?? slugFallback?.cornerRadius ?? DEFAULT_IDENTITY.cornerRadius) as CornerRadius;
  const surfaceMood = (source.surfaceMood ?? slugFallback?.surfaceMood ?? DEFAULT_IDENTITY.surfaceMood) as SurfaceMood;
  const slogan = source.slogan ?? slugFallback?.slogan ?? null;
  const logoUrl = source.logoUrl ?? slugFallback?.logoUrl ?? null;
  const bannerUrl = source.bannerUrl ?? slugFallback?.bannerUrl ?? null;
  const ticketFooterMessage = source.ticketFooterMessage ?? slugFallback?.ticketFooterMessage ?? null;
  const wifiSsid = source.wifiSsid ?? slugFallback?.wifiSsid ?? null;
  const wifiPassword = source.wifiPassword ?? slugFallback?.wifiPassword ?? null;
  const taxId = source.taxId ?? slugFallback?.taxId ?? null;
  const promoBannerText = source.promoBannerText ?? slugFallback?.promoBannerText ?? null;
  const instagramHandle = source.instagramHandle ?? slugFallback?.instagramHandle ?? null;
  const whatsappNumber = source.whatsappNumber ?? slugFallback?.whatsappNumber ?? null;
  const storyText = source.storyText ?? slugFallback?.storyText ?? null;
  const openingHours = source.openingHours ?? slugFallback?.openingHours ?? null;
  const address = source.address ?? slugFallback?.address ?? null;
  const googleMapsUrl = source.googleMapsUrl ?? slugFallback?.googleMapsUrl ?? null;
  const phoneNumber = source.phoneNumber ?? slugFallback?.phoneNumber ?? null;
  const googleReviewsUrl = source.googleReviewsUrl ?? slugFallback?.googleReviewsUrl ?? null;
  const currencyCode = (source.currencyCode ?? slugFallback?.currencyCode ?? "MXN") as CurrencyCode;
  const tipPresets = source.tipPresets ?? slugFallback?.tipPresets ?? "10,15,20";
  const seasonalTheme = source.seasonalTheme ?? slugFallback?.seasonalTheme ?? null;

  return {
    hue,
    chroma,
    hueDark,
    chromaDark,
    mode,
    displayFont: Object.hasOwn(DISPLAY_FONT_STACK, displayFont) ? displayFont : DEFAULT_IDENTITY.displayFont,
    menuLayout: menuLayout in { grid: 1, editorial: 1, bistro: 1 } ? menuLayout : DEFAULT_IDENTITY.menuLayout,
    cornerRadius: cornerRadius in CORNER_RADIUS_PX ? cornerRadius : DEFAULT_IDENTITY.cornerRadius,
    surfaceMood: surfaceMood in { neutral: 1, warm_paper: 1, obsidian: 1 } ? surfaceMood : DEFAULT_IDENTITY.surfaceMood,
    slogan,
    logoUrl,
    bannerUrl,
    ticketFooterMessage,
    wifiSsid,
    wifiPassword,
    taxId,
    promoBannerText,
    instagramHandle,
    whatsappNumber,
    storyText,
    openingHours,
    address,
    googleMapsUrl,
    phoneNumber,
    googleReviewsUrl,
    currencyCode,
    tipPresets,
    seasonalTheme,
  };
}

/** Convierte un tono HUE (0-360) a un color HEX aproximado (#RRGGBB) para previsualización */
export function hueToHex(hue: number): string {
  const boundedHue = Math.min(360, Math.max(0, hue));
  const s = 0.72;
  const l = 0.48;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((boundedHue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (boundedHue < 60) { r = c; g = x; b = 0; }
  else if (boundedHue < 120) { r = x; g = c; b = 0; }
  else if (boundedHue < 180) { r = 0; g = c; b = x; }
  else if (boundedHue < 240) { r = 0; g = x; b = c; }
  else if (boundedHue < 300) { r = x; g = 0; b = c; }
  else { r = c; g = 0; b = x; }
  const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Convierte un código HEX (#RRGGBB o #RGB) a tono HUE (0-360) para calibrar OKLCH */
export function hexToHue(hex: string): number {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6 && clean.length !== 3) return DEFAULT_IDENTITY.hue;
  let r = 0, g = 0, b = 0;
  if (clean.length === 3) {
    r = parseInt(clean[0] + clean[0], 16) / 255;
    g = parseInt(clean[1] + clean[1], 16) / 255;
    b = parseInt(clean[2] + clean[2], 16) / 255;
  } else {
    r = parseInt(clean.substring(0, 2), 16) / 255;
    g = parseInt(clean.substring(2, 4), 16) / 255;
    b = parseInt(clean.substring(4, 6), 16) / 255;
  }
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h = 0;
  if (max === r) {
    h = ((g - b) / d) % 6;
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  h = Math.round(h * 60);
  if (h < 0) h += 360;
  return h;
}

/**
 * Custom properties que hay que colgar del contenedor de la app para que los
 * tokens de `globals.css` deriven el acento del restaurante. Se aplican como
 * `style` en vez de generar clases: el hue es un dato, no una variante.
 */
export function identityStyle(identity: TenantIdentity): CSSProperties {
  const bounded = (value: number, maximum: number, fallback: number) =>
    typeof value === "number" && Number.isFinite(value)
      ? Math.min(maximum, Math.max(0, value))
      : fallback;

  const font = Object.hasOwn(DISPLAY_FONT_STACK, identity.displayFont)
    ? identity.displayFont
    : DEFAULT_IDENTITY.displayFont;

  const cardRadius = CORNER_RADIUS_PX[identity.cornerRadius] || CORNER_RADIUS_PX.organic;

  return {
    "--brand-hue": String(bounded(identity.hue, 360, DEFAULT_IDENTITY.hue)),
    "--brand-chroma": String(bounded(identity.chroma, 0.4, DEFAULT_IDENTITY.chroma)),
    "--brand-hue-dark": String(bounded(identity.hueDark, 360, DEFAULT_IDENTITY.hueDark)),
    "--brand-chroma-dark": String(bounded(identity.chromaDark, 0.4, DEFAULT_IDENTITY.chromaDark)),
    "--font-display-family": DISPLAY_FONT_STACK[font],
    "--card-radius": cardRadius,
  } as CSSProperties;
}

/**
 * Comprime y optimiza un archivo de imagen en el navegador mediante HTMLCanvas.
 * Redimensiona a dimensiones maximas manteniendo proporcion y exporta en formato
 * WebP (con fallback a JPEG) devolviendo una Data URL de bajo peso (<200KB).
 */
export async function optimizeImageFile(
  file: File,
  maxWidth = 1200,
  maxHeight = 600,
  quality = 0.82
): Promise<string> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return "";
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo de imagen."));
    reader.onload = (readerEvent) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Formato de imagen no soportado o corrupto."));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(readerEvent.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        try {
          const webpData = canvas.toDataURL("image/webp", quality);
          if (webpData && webpData.startsWith("data:image/webp")) {
            resolve(webpData);
            return;
          }
        } catch {
          // fallback
        }
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = readerEvent.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Monograma del restaurante: la primera letra de su nombre sobre el color de
 * marca. Hace de logo cuando no hay imagen disponible.
 */
export function monogramOf(name: string | undefined): string {
  return name?.trim().charAt(0).toUpperCase() || "C";
}
