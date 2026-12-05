"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon, RotateCcwIcon, SparklesIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SeasonalBanner } from "@/components/shared/seasonal-banner";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import { SEASONAL_THEMES, getSeasonalTheme } from "@/lib/seasonal-themes";
import type {
  RestaurantSettingsResponse,
  SeasonalThemeId,
  UpdateRestaurantSettingsRequest,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Temas Estacionales en 1 Clic (sin sobrescribir ni perder la marca guardada).
 * Activa temporalmente un ambiente festivo sobre el Menú QR, el Micro-sitio y
 * el Login privado, y permite restaurar el tema original en 1 clic.
 */
export function SeasonalThemesSection() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.detail(),
    queryFn: () => api.get<RestaurantSettingsResponse>(endpoints.settings.detail()),
  });

  const saved = settingsQuery.data;
  const activeSeasonal = getSeasonalTheme(saved?.seasonalTheme);

  const toggleMutation = useMutation({
    mutationFn: (seasonalTheme: SeasonalThemeId | "NONE") =>
      api.patch<RestaurantSettingsResponse>(endpoints.settings.update(), {
        seasonalTheme,
      } satisfies UpdateRestaurantSettingsRequest),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.settings.detail(), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.session.me() });
      const active = getSeasonalTheme(updated.seasonalTheme);
      if (active) {
        toast.success(`Ambiente de ${active.name} activado. Tu marca original sigue guardada.`);
      } else {
        toast.success("Tema original restaurado en 1 clic.");
      }
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "No se pudo cambiar el tema estacional.",
      );
    },
  });

  if (!saved) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2">
            <SparklesIcon className="size-5 text-brand" />
            Temas Estacionales en 1 Clic
          </CardTitle>
          <CardDescription>
            Activa temporalmente un ambiente festivo con banner y detalles sutiles en tu Menú QR,
            Micro-sitio y Login privado. Tu color de marca, tipografía y portada permanecen
            guardados intactos.
          </CardDescription>
        </div>
        {activeSeasonal && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={toggleMutation.isPending}
            onClick={() => toggleMutation.mutate("NONE")}
            className="shrink-0 gap-1.5 border-brand/40 text-brand hover:bg-brand/10"
          >
            <RotateCcwIcon className="size-3.5" />
            Restaurar mi tema original
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {activeSeasonal && (
          <div className="space-y-2 rounded-2xl border border-border/80 bg-muted/20 p-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-foreground">
                Ambiente activo ahora:{" "}
                <strong>
                  {activeSeasonal.emoji} {activeSeasonal.name}
                </strong>
              </span>
              <Badge variant="outline" className="text-[10px]">
                Marca original protegida
              </Badge>
            </div>
            <SeasonalBanner seasonalTheme={activeSeasonal.id} className="rounded-xl" />
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {SEASONAL_THEMES.map((theme) => {
            const isActive = activeSeasonal?.id === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                disabled={toggleMutation.isPending}
                onClick={() => toggleMutation.mutate(isActive ? "NONE" : theme.id)}
                className={cn(
                  "group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98]",
                  isActive
                    ? "border-brand bg-brand/10 ring-2 ring-brand/30 shadow-sm"
                    : "border-border/80 bg-card hover:border-brand/50 hover:shadow-xs",
                )}
              >
                <div
                  className="mb-3 h-2 w-full rounded-full"
                  style={{ background: theme.accentGradient }}
                />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xl leading-none" aria-hidden>
                      {theme.emoji}
                    </span>
                    {isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-brand-foreground">
                        <CheckIcon className="size-3" /> Activo
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {theme.seasonLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-foreground">{theme.name}</p>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    {theme.description}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-border/50 text-[11px] font-semibold text-brand">
                  {isActive ? "Clic para desactivar" : "Activar en 1 clic"}
                </div>
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
