"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  SparklesIcon,
  PaletteIcon,
  TypeIcon,
  SunIcon,
  MoonIcon,
  ImageIcon,
  SmartphoneIcon,
  CheckIcon,
  ShoppingBagIcon,
  RefreshCwIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryState } from "@/components/shared/query-state";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import {
  DEFAULT_IDENTITY,
  THEME_PRESETS,
  identityStyle,
  monogramOf,
  type DisplayFont,
  type TenantIdentity,
  type ThemePreset,
} from "@/lib/tenant-theme";
import type { RestaurantSettingsResponse, UpdateRestaurantSettingsRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

const FONT_OPTIONS: ReadonlyArray<{ id: DisplayFont; label: string; sample: string; desc: string }> = [
  {
    id: "serif",
    label: "Serif Clásica",
    sample: "Instrument Serif",
    desc: "Artesanal, sofisticada y tradicional. Para cocina de autor, asadores y vinos.",
  },
  {
    id: "grotesk",
    label: "Grotesk Moderna",
    sample: "Space Grotesk",
    desc: "Vibrante, actual y de alto impacto. Ideal para bistros, cafeterías y bares.",
  },
  {
    id: "sans",
    label: "Sans Minimalista",
    sample: "Geist Sans",
    desc: "Limpia, geométrica y funcional. Excelente para cevicherías y cocina contemporánea.",
  },
];

export function BrandIdentitySection() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.detail(),
    queryFn: () => api.get<RestaurantSettingsResponse>(endpoints.settings.detail()),
  });

  const saved = settingsQuery.data;

  // Estados locales borradores
  const [draftHue, setDraftHue] = useState<number | null>(null);
  const [draftChroma, setDraftChroma] = useState<number | null>(null);
  const [draftHueDark, setDraftHueDark] = useState<number | null>(null);
  const [draftChromaDark, setDraftChromaDark] = useState<number | null>(null);
  const [draftFont, setDraftFont] = useState<DisplayFont | null>(null);
  const [draftMode, setDraftMode] = useState<"light" | "dark" | null>(null);
  const [draftSlogan, setDraftSlogan] = useState<string | null>(null);
  const [draftLogoUrl, setDraftLogoUrl] = useState<string | null>(null);
  const [draftBannerUrl, setDraftBannerUrl] = useState<string | null>(null);

  // Modo interactivo en la vista previa del teléfono (para probar claro/oscuro)
  const [previewTestMode, setPreviewTestMode] = useState<"light" | "dark" | null>(null);

  // Valores activos resolviendo borrador o valor guardado
  const activeHue = draftHue ?? saved?.brandHue ?? DEFAULT_IDENTITY.hue;
  const activeChroma = draftChroma ?? saved?.brandChroma ?? DEFAULT_IDENTITY.chroma;
  const activeHueDark = draftHueDark ?? saved?.brandHueDark ?? DEFAULT_IDENTITY.hueDark;
  const activeChromaDark = draftChromaDark ?? saved?.brandChromaDark ?? DEFAULT_IDENTITY.chromaDark;
  const activeFont = (draftFont ?? saved?.displayFont ?? DEFAULT_IDENTITY.displayFont) as DisplayFont;
  const activeMode = (draftMode ?? saved?.themeMode ?? DEFAULT_IDENTITY.mode) as "light" | "dark";
  const activeSlogan = draftSlogan !== null ? draftSlogan : (saved?.slogan ?? "");
  const activeLogoUrl = draftLogoUrl !== null ? draftLogoUrl : (saved?.logoUrl ?? "");
  const activeBannerUrl = draftBannerUrl !== null ? draftBannerUrl : (saved?.bannerUrl ?? "");

  const currentIdentity: TenantIdentity = useMemo(
    () => ({
      hue: activeHue,
      chroma: activeChroma,
      hueDark: activeHueDark,
      chromaDark: activeChromaDark,
      mode: activeMode,
      displayFont: activeFont,
      slogan: activeSlogan,
      logoUrl: activeLogoUrl,
      bannerUrl: activeBannerUrl,
    }),
    [
      activeHue,
      activeChroma,
      activeHueDark,
      activeChromaDark,
      activeMode,
      activeFont,
      activeSlogan,
      activeLogoUrl,
      activeBannerUrl,
    ],
  );

  const previewStyle = useMemo(() => identityStyle(currentIdentity), [currentIdentity]);

  // Detección de cambios pendientes
  const hasChanges =
    draftHue !== null ||
    draftChroma !== null ||
    draftHueDark !== null ||
    draftChromaDark !== null ||
    draftFont !== null ||
    draftMode !== null ||
    draftSlogan !== null ||
    draftLogoUrl !== null ||
    draftBannerUrl !== null;

  const saveMutation = useMutation({
    mutationFn: (body: UpdateRestaurantSettingsRequest) =>
      api.patch<RestaurantSettingsResponse>(endpoints.settings.update(), body),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.settings.detail(), updated);
      // Limpiar borradores
      setDraftHue(null);
      setDraftChroma(null);
      setDraftHueDark(null);
      setDraftChromaDark(null);
      setDraftFont(null);
      setDraftMode(null);
      setDraftSlogan(null);
      setDraftLogoUrl(null);
      setDraftBannerUrl(null);

      // Refrescar sesión para actualizar layout del personal inmediatamente
      queryClient.invalidateQueries({ queryKey: queryKeys.session.me() });
      toast.success("Identidad y estética de marca actualizada.");
    },
  });

  const handleApplyPreset = (preset: ThemePreset) => {
    setDraftHue(preset.identity.hue);
    setDraftChroma(preset.identity.chroma);
    setDraftHueDark(preset.identity.hueDark);
    setDraftChromaDark(preset.identity.chromaDark);
    setDraftFont(preset.identity.displayFont);
    setDraftMode(preset.identity.mode);
    toast.info(`Preset aplicado: "${preset.name}"`);
  };

  const handleResetToSaved = () => {
    setDraftHue(null);
    setDraftChroma(null);
    setDraftHueDark(null);
    setDraftChromaDark(null);
    setDraftFont(null);
    setDraftMode(null);
    setDraftSlogan(null);
    setDraftLogoUrl(null);
    setDraftBannerUrl(null);
  };

  const handleSave = () => {
    saveMutation.mutate({
      brandHue: activeHue,
      brandChroma: activeChroma,
      brandHueDark: activeHueDark,
      brandChromaDark: activeChromaDark,
      themeMode: activeMode,
      displayFont: activeFont,
      slogan: activeSlogan.trim() || null,
      logoUrl: activeLogoUrl.trim() || null,
      bannerUrl: activeBannerUrl.trim() || null,
    });
  };

  const apiError = saveMutation.error instanceof ApiError ? saveMutation.error : null;

  const simulatedPhoneMode = previewTestMode ?? activeMode;

  return (
    <QueryState isLoading={settingsQuery.isLoading} error={settingsQuery.error}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna izquierda: Configuración y controles (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <PaletteIcon className="w-5 h-5 text-brand" />
                    Identidad y Estética del Restaurante
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Personaliza la paleta cromática, tipografía y presencia visual de tu marca. Se
                    refleja automáticamente en tu menú QR digital y en las pantallas del equipo.
                  </CardDescription>
                </div>
                {hasChanges && (
                  <Badge variant="secondary" className="border-brand/40 text-brand">
                    Cambios sin guardar
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              {apiError && (
                <Alert variant="destructive">
                  <AlertTitle>No se pudo guardar la identidad</AlertTitle>
                  <AlertDescription>
                    {apiError.errors?.brandHue ?? apiError.errors?.displayFont ?? apiError.message}
                  </AlertDescription>
                </Alert>
              )}

              {/* 1. Presets Curados */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <SparklesIcon className="w-4 h-4 text-amber-500" />
                    Estilos preconfigurados (1-Clic)
                  </Label>
                  <span className="text-xs text-muted-foreground">Paletas con armonía probada</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {THEME_PRESETS.map((preset) => {
                    const isSelected =
                      activeHue === preset.identity.hue &&
                      activeFont === preset.identity.displayFont &&
                      activeMode === preset.identity.mode;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        className={cn(
                          "relative text-left p-3 rounded-lg border transition-all text-xs flex flex-col justify-between gap-2 hover:border-brand/60 active:scale-98",
                          isSelected
                            ? "border-brand bg-brand-tint/20 ring-1 ring-brand"
                            : "border-border hover:bg-muted/50",
                        )}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span
                            className="size-4 rounded-full border border-black/10 shrink-0 shadow-xs"
                            style={{ backgroundColor: preset.previewColor }}
                            aria-hidden
                          />
                          {isSelected && <CheckIcon className="w-3.5 h-3.5 text-brand" />}
                        </div>
                        <div>
                          <div className="font-semibold text-foreground leading-tight">
                            {preset.name}
                          </div>
                          <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                            {preset.category}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Ajuste Fino de Color (Hue Slider) */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <Label htmlFor="hue-slider" className="text-sm font-semibold">
                    Tono del color de marca (Hue: {activeHue}°)
                  </Label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Muestra:</span>
                    <span
                      className="size-5 rounded-md border border-border shadow-xs"
                      style={{ backgroundColor: `oklch(0.55 0.16 ${activeHue})` }}
                      aria-hidden
                    />
                  </div>
                </div>

                {/* Espectro cromático interactivo */}
                <div className="relative pt-1">
                  <input
                    id="hue-slider"
                    type="range"
                    min="0"
                    max="360"
                    value={activeHue}
                    onChange={(e) => setDraftHue(Number(e.target.value))}
                    className="w-full h-3 rounded-lg cursor-pointer appearance-none accent-foreground"
                    style={{
                      background:
                        "linear-gradient(to right, #ef4444, #f97316, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ec4899, #ef4444)",
                    }}
                  />
                  <div className="flex justify-between text-[10px] text-muted-foreground mt-1 px-1">
                    <span>Rojos (0°)</span>
                    <span>Cálidos (45°)</span>
                    <span>Verdes (140°)</span>
                    <span>Azules (230°)</span>
                    <span>Púrpuras (300°)</span>
                  </div>
                </div>
              </div>

              {/* 3. Selección de Tipografía de Títulos */}
              <div className="space-y-3 pt-2 border-t">
                <Label className="text-sm font-semibold flex items-center gap-1.5">
                  <TypeIcon className="w-4 h-4 text-muted-foreground" />
                  Tipografía para títulos y encabezados
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {FONT_OPTIONS.map((font) => {
                    const isSelected = activeFont === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        onClick={() => setDraftFont(font.id)}
                        className={cn(
                          "p-3 rounded-lg border text-left transition-all flex flex-col justify-between gap-2 hover:border-brand/60",
                          isSelected
                            ? "border-brand bg-brand-tint/20 ring-1 ring-brand"
                            : "border-border hover:bg-muted/50",
                        )}
                      >
                        <div>
                          <div className="text-base font-semibold leading-none">{font.label}</div>
                          <div className="text-xs text-muted-foreground mt-1">{font.sample}</div>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug">{font.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Modo por Defecto */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-semibold">Modo visual preferido</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Estilo con el que abrirá el menú QR por defecto (los comensales pueden alternar).
                    </p>
                  </div>
                  <div className="flex rounded-lg border p-1 bg-muted/40 gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={activeMode === "light" ? "default" : "ghost"}
                      className={cn("h-7 text-xs px-2.5", activeMode === "light" && "bg-brand text-brand-foreground")}
                      onClick={() => setDraftMode("light")}
                    >
                      <SunIcon className="w-3.5 h-3.5 mr-1" />
                      Claro (Día)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={activeMode === "dark" ? "default" : "ghost"}
                      className={cn("h-7 text-xs px-2.5", activeMode === "dark" && "bg-brand text-brand-foreground")}
                      onClick={() => setDraftMode("dark")}
                    >
                      <MoonIcon className="w-3.5 h-3.5 mr-1" />
                      Oscuro (Noche)
                    </Button>
                  </div>
                </div>
              </div>

              {/* 5. Marca, Eslogan y Recursos */}
              <div className="space-y-3 pt-2 border-t">
                <Label className="text-sm font-semibold flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-muted-foreground" />
                  Textos y recursos de marca
                </Label>
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <Label htmlFor="brand-slogan" className="text-xs text-muted-foreground">
                      Eslogan o frase de bienvenida
                    </Label>
                    <Input
                      id="brand-slogan"
                      placeholder="Ej. Cortes al carbón y cocina de leña desde 1998"
                      value={activeSlogan}
                      onChange={(e) => setDraftSlogan(e.target.value)}
                      maxLength={200}
                      className="mt-1"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="brand-logo" className="text-xs text-muted-foreground">
                        URL de Logotipo (PNG / SVG)
                      </Label>
                      <Input
                        id="brand-logo"
                        placeholder="https://.../logo.png"
                        value={activeLogoUrl}
                        onChange={(e) => setDraftLogoUrl(e.target.value)}
                        maxLength={512}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="brand-banner" className="text-xs text-muted-foreground">
                        URL de Portada / Banner (WebP / JPG)
                      </Label>
                      <Input
                        id="brand-banner"
                        placeholder="https://.../banner.jpg"
                        value={activeBannerUrl}
                        onChange={(e) => setDraftBannerUrl(e.target.value)}
                        maxLength={512}
                        className="mt-1"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Botones de Acción */}
              <div className="flex items-center justify-between pt-4 border-t">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetToSaved}
                  disabled={!hasChanges || saveMutation.isPending}
                >
                  <RefreshCwIcon className="w-3.5 h-3.5 mr-1.5" />
                  Descartar cambios
                </Button>
                <Button
                  type="button"
                  onClick={handleSave}
                  disabled={!hasChanges || saveMutation.isPending}
                  className="bg-brand text-brand-foreground hover:bg-brand/90"
                >
                  {saveMutation.isPending ? "Guardando…" : "Guardar identidad de marca"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Columna derecha: Simulador Interactivo en Vivo (5 cols) */}
        <div className="lg:col-span-5 sticky top-6">
          <Card className="overflow-hidden border-2 border-border shadow-md">
            <CardHeader className="bg-muted/30 pb-3 border-b">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <SmartphoneIcon className="w-4 h-4 text-brand" />
                  <span className="text-xs font-semibold tracking-wide uppercase text-muted-foreground">
                    Vista previa en vivo (Menú QR)
                  </span>
                </div>
                {/* Toggle interactivo para probar ambos modos */}
                <div className="flex items-center gap-1 bg-background/80 rounded-md p-0.5 border">
                  <button
                    type="button"
                    onClick={() => setPreviewTestMode("light")}
                    className={cn(
                      "p-1 rounded text-xs transition-colors",
                      simulatedPhoneMode === "light"
                        ? "bg-brand text-brand-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    title="Simular comensal en modo claro"
                  >
                    <SunIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTestMode("dark")}
                    className={cn(
                      "p-1 rounded text-xs transition-colors",
                      simulatedPhoneMode === "dark"
                        ? "bg-brand text-brand-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    title="Simular comensal en modo oscuro"
                  >
                    <MoonIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 bg-muted/10">
              {/* Marco de Teléfono Inteligente */}
              <div
                style={previewStyle}
                className={cn(
                  "relative mx-auto rounded-3xl border-4 border-neutral-800 shadow-2xl overflow-hidden max-w-[320px] transition-colors",
                  simulatedPhoneMode === "dark" ? "bg-neutral-950 text-neutral-100" : "bg-neutral-50 text-neutral-900",
                )}
              >
                {/* Bocina / Isla dinámica del teléfono */}
                <div className="h-4 bg-neutral-800 flex justify-center items-center">
                  <div className="w-16 h-1.5 bg-neutral-950 rounded-full" />
                </div>

                {/* Banner de portada si existe */}
                {activeBannerUrl ? (
                  <div className="h-20 w-full overflow-hidden relative">
                    <img
                      src={activeBannerUrl}
                      alt="Banner"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/60" />
                  </div>
                ) : (
                  <div
                    className="h-12 w-full opacity-40"
                    style={{
                      background: `linear-gradient(135deg, oklch(0.55 0.16 ${activeHue}), oklch(0.35 0.12 ${activeHue}))`,
                    }}
                  />
                )}

                {/* Header del restaurante */}
                <div className="p-3 pt-2">
                  <div className="flex items-center gap-2.5">
                    {/* Logo o Monograma */}
                    {activeLogoUrl ? (
                      <img
                        src={activeLogoUrl}
                        alt="Logo"
                        className="size-9 rounded-lg object-contain border bg-white p-0.5 shadow-xs"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <div
                        className="size-9 rounded-lg flex items-center justify-center font-bold text-base shadow-xs text-brand-foreground"
                        style={{
                          backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})`,
                          fontFamily: "var(--font-display-family)",
                        }}
                      >
                        {monogramOf(saved?.name)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-bold text-sm leading-tight truncate"
                        style={{ fontFamily: "var(--font-display-family)" }}
                      >
                        {saved?.name || "Tu Restaurante"}
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate">
                        {activeSlogan || "Mesa 4 · Menú Digital"}
                      </div>
                    </div>
                  </div>

                  {/* Barra de categorías en el teléfono */}
                  <div className="flex gap-1.5 mt-3 overflow-x-auto pb-1 no-scrollbar text-[11px]">
                    <span
                      className="px-2.5 py-0.5 rounded-full font-medium shadow-xs text-brand-foreground"
                      style={{ backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                    >
                      Especialidades
                    </span>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full border",
                        simulatedPhoneMode === "dark"
                          ? "border-neutral-800 text-neutral-400"
                          : "border-neutral-200 text-neutral-600",
                      )}
                    >
                      Bebidas
                    </span>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full border",
                        simulatedPhoneMode === "dark"
                          ? "border-neutral-800 text-neutral-400"
                          : "border-neutral-200 text-neutral-600",
                      )}
                    >
                      Postres
                    </span>
                  </div>

                  {/* Platillos de muestra en el teléfono */}
                  <div className="mt-2.5 space-y-2">
                    <div
                      className={cn(
                        "p-2 rounded-xl border flex items-center justify-between gap-2 shadow-xs",
                        simulatedPhoneMode === "dark"
                          ? "bg-neutral-900 border-neutral-800"
                          : "bg-white border-neutral-150",
                      )}
                    >
                      <div className="min-w-0">
                        <div
                          className="font-semibold text-xs leading-tight"
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          Taco de Rib Eye Especial
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                          Con queso costra y guacamole artesanal
                        </div>
                        <div
                          className="text-xs font-bold mt-1"
                          style={{ color: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                        >
                          $165.00
                        </div>
                      </div>
                      <button
                        type="button"
                        className="px-2 py-1 rounded-md text-[10px] font-semibold shrink-0 text-brand-foreground"
                        style={{ backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                      >
                        + Agregar
                      </button>
                    </div>

                    <div
                      className={cn(
                        "p-2 rounded-xl border flex items-center justify-between gap-2 shadow-xs",
                        simulatedPhoneMode === "dark"
                          ? "bg-neutral-900 border-neutral-800"
                          : "bg-white border-neutral-150",
                      )}
                    >
                      <div className="min-w-0">
                        <div
                          className="font-semibold text-xs leading-tight"
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          Agua de Jamaica con Romero
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                          Infusión fresca y endulzada con agave
                        </div>
                        <div
                          className="text-xs font-bold mt-1"
                          style={{ color: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                        >
                          $55.00
                        </div>
                      </div>
                      <button
                        type="button"
                        className="px-2 py-1 rounded-md text-[10px] font-semibold shrink-0 text-brand-foreground"
                        style={{ backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                      >
                        + Agregar
                      </button>
                    </div>
                  </div>

                  {/* Barra flotante inferior de pedido en el teléfono */}
                  <div
                    className="mt-3 p-2 rounded-xl flex items-center justify-between text-brand-foreground shadow-md"
                    style={{ backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <ShoppingBagIcon className="w-3.5 h-3.5" />
                      <span>1 platillo</span>
                    </div>
                    <span className="text-xs font-bold">$165.00</span>
                  </div>
                </div>

                {/* Barra de inicio del teléfono */}
                <div className="h-4 flex justify-center items-center pb-1">
                  <div className="w-20 h-1 bg-neutral-600 rounded-full" />
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground text-center mt-3">
                Cualquier cambio se sincroniza de inmediato con el menú que ven tus clientes al escanear el QR de mesa.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </QueryState>
  );
}
