"use client";

import { getSeasonalTheme } from "@/lib/seasonal-themes";
import type { SeasonalThemeId } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SeasonalBannerProps {
  seasonalTheme?: SeasonalThemeId | string | null;
  compact?: boolean;
  className?: string;
}

/**
 * Franja festiva y detalle visual sutil para los Temas Estacionales en 1 Clic.
 * Se superpone sin alterar la identidad ni los colores guardados del restaurante.
 */
export function SeasonalBanner({ seasonalTheme, compact = false, className }: SeasonalBannerProps) {
  const theme = getSeasonalTheme(seasonalTheme);
  if (!theme) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label={`Ambiente estacional: ${theme.name}`}
      data-seasonal-theme={theme.id}
      style={{ background: theme.accentGradient }}
      className={cn(
        "relative overflow-hidden text-white shadow-xs",
        compact ? "px-3 py-1.5 text-[11px]" : "px-4 py-2 text-xs",
        className,
      )}
    >
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden className="shrink-0 text-sm leading-none">
            {theme.emoji}
          </span>
          <span className="truncate font-semibold tracking-tight">{theme.bannerText}</span>
        </div>
        {!compact && (
          <span
            aria-hidden
            className="hidden shrink-0 text-[11px] opacity-90 sm:inline-block"
          >
            {theme.motifs}
          </span>
        )}
      </div>
    </div>
  );
}
