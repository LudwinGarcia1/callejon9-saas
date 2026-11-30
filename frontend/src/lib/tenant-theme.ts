import type { CSSProperties } from "react";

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
  /** Eslogan comercial o descripcion breve del restaurante. */
  slogan?: string | null;
  /** URL del logotipo oficial. */
  logoUrl?: string | null;
  /** URL del banner de portada para el menu QR del comensal. */
  bannerUrl?: string | null;
}

/** Lista cerrada de tipografias de display permitidas. */
export type DisplayFont = "serif" | "grotesk" | "sans";

export const DISPLAY_FONT_STACK: Record<DisplayFont, string> = {
  serif: "var(--font-instrument-serif), Georgia, serif",
  grotesk: "var(--font-space-grotesk), system-ui, sans-serif",
  sans: "var(--font-geist-sans), system-ui, sans-serif",
};

/** Terracota, claro, Instrument Serif: la identidad del sistema sin personalizar. */
export const DEFAULT_IDENTITY: TenantIdentity = {
  hue: 34,
  chroma: 0.13,
  hueDark: 45,
  chromaDark: 0.14,
  mode: "light",
  displayFont: "serif",
  slogan: null,
  logoUrl: null,
  bannerUrl: null,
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
      hue?: number;
      chroma?: number;
      hueDark?: number;
      chromaDark?: number;
      mode?: "light" | "dark";
      slogan?: string | null;
      logoUrl?: string | null;
      bannerUrl?: string | null;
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
  const slogan = source.slogan ?? slugFallback?.slogan ?? null;
  const logoUrl = source.logoUrl ?? slugFallback?.logoUrl ?? null;
  const bannerUrl = source.bannerUrl ?? slugFallback?.bannerUrl ?? null;

  return {
    hue,
    chroma,
    hueDark,
    chromaDark,
    mode,
    displayFont: Object.hasOwn(DISPLAY_FONT_STACK, displayFont) ? displayFont : DEFAULT_IDENTITY.displayFont,
    slogan,
    logoUrl,
    bannerUrl,
  };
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

  return {
    "--brand-hue": String(bounded(identity.hue, 360, DEFAULT_IDENTITY.hue)),
    "--brand-chroma": String(bounded(identity.chroma, 0.4, DEFAULT_IDENTITY.chroma)),
    "--brand-hue-dark": String(bounded(identity.hueDark, 360, DEFAULT_IDENTITY.hueDark)),
    "--brand-chroma-dark": String(bounded(identity.chromaDark, 0.4, DEFAULT_IDENTITY.chromaDark)),
    "--font-display-family": DISPLAY_FONT_STACK[font],
  } as CSSProperties;
}

/**
 * Monograma del restaurante: la primera letra de su nombre sobre el color de
 * marca. Hace de logo cuando no hay imagen disponible.
 */
export function monogramOf(name: string | undefined): string {
  return name?.trim().charAt(0).toUpperCase() || "C";
}
