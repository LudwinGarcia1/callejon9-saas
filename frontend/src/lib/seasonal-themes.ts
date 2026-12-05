import type { SeasonalThemeId } from "./types";

export interface SeasonalThemeDefinition {
  id: SeasonalThemeId;
  name: string;
  emoji: string;
  seasonLabel: string;
  description: string;
  bannerText: string;
  /** Degradado decorativo sutil para franja superior y banner festivo. */
  accentGradient: string;
  /** Borde y acento de chip en modo claro/oscuro. */
  badgeClass: string;
  /** Motivo decorativo discreto en la cinta festiva. */
  motifs: string;
  /** Color de vista previa para tarjetas en el panel Admin. */
  previewHex: string;
}

export const SEASONAL_THEMES: ReadonlyArray<SeasonalThemeDefinition> = [
  {
    id: "NAVIDAD",
    name: "Navidad",
    emoji: "🎄",
    seasonLabel: "Diciembre",
    description: "Destellos dorados, pino invernal y mensaje festivo de temporada.",
    bannerText: "¡Felices Fiestas! Descubre nuestros sabores especiales de temporada",
    accentGradient: "linear-gradient(90deg, #14532d 0%, #991b1b 55%, #b45309 100%)",
    badgeClass: "bg-emerald-950/90 text-amber-100 border-amber-400/40",
    motifs: "❄️ ✨ 🎄 ✨ ❄️",
    previewHex: "#991b1b",
  },
  {
    id: "SAN_VALENTIN",
    name: "San Valentín",
    emoji: "💘",
    seasonLabel: "Febrero",
    description: "Matiz romántico en rosa vino y acentos cálidos para cenas especiales.",
    bannerText: "Mes del Amor y la Amistad · Celebra un momento inolvidable con nosotros",
    accentGradient: "linear-gradient(90deg, #881337 0%, #be123c 55%, #db2777 100%)",
    badgeClass: "bg-rose-950/90 text-rose-100 border-rose-400/40",
    motifs: "💘 ✨ 🌹 ✨ 💘",
    previewHex: "#be123c",
  },
  {
    id: "DIA_DE_MUERTOS",
    name: "Día de Muertos",
    emoji: "🌼",
    seasonLabel: "Noviembre",
    description: "Cempasúchil dorado y papel picado morado en honor a nuestras tradiciones.",
    bannerText: "Celebrando nuestras tradiciones · Especial de Día de Muertos",
    accentGradient: "linear-gradient(90deg, #581c87 0%, #c2410c 55%, #d97706 100%)",
    badgeClass: "bg-purple-950/90 text-amber-100 border-amber-400/50",
    motifs: "🌼 🕯️ 💀 🕯️ 🌼",
    previewHex: "#c2410c",
  },
  {
    id: "HALLOWEEN",
    name: "Halloween",
    emoji: "🎃",
    seasonLabel: "Octubre",
    description: "Aura nocturna en calabaza y violeta para ediciones limitadas de otoño.",
    bannerText: "Noche de Halloween · Ediciones especiales por tiempo limitado",
    accentGradient: "linear-gradient(90deg, #1e1b4b 0%, #6d28d9 50%, #ea580c 100%)",
    badgeClass: "bg-indigo-950/90 text-orange-100 border-orange-400/40",
    motifs: "🎃 🌙 🦇 🌙 🎃",
    previewHex: "#ea580c",
  },
  {
    id: "FIESTAS_PATRIAS",
    name: "Fiestas Patrias",
    emoji: "🇲🇽",
    seasonLabel: "Septiembre",
    description: "Cinta tricolor elegante en verde, blanco y carmesí con espíritu mexicano.",
    bannerText: "¡Viva México! Sabores patrios preparados al momento para celebrar juntos",
    accentGradient: "linear-gradient(90deg, #047857 0%, #0f766e 35%, #b91c1c 100%)",
    badgeClass: "bg-emerald-950/90 text-white border-emerald-400/40",
    motifs: "🇲🇽 ✨ 🎺 ✨ 🇲🇽",
    previewHex: "#047857",
  },
];

export function getSeasonalTheme(
  id?: SeasonalThemeId | string | null,
): SeasonalThemeDefinition | null {
  if (!id || id === "NONE") {
    return null;
  }
  const normalized = String(id).trim().toUpperCase();
  return SEASONAL_THEMES.find((theme) => theme.id === normalized) ?? null;
}
