"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  PaletteIcon,
  SparklesIcon,
  TypeIcon,
  SunIcon,
  MoonIcon,
  ImageIcon,
  SmartphoneIcon,
  CheckIcon,
  ShoppingBagIcon,
  RefreshCwIcon,
  UploadCloudIcon,
  LayoutGridIcon,
  BookOpenIcon,
  ListIcon,
  SquareIcon,
  XIcon,
  ReceiptTextIcon,
  WifiIcon,
  MegaphoneIcon,
  Share2Icon,
  PipetteIcon,
  GlobeIcon,
  ClockIcon,
  MapPinIcon,
  PhoneIcon,
  CopyIcon,
  ExternalLinkIcon,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { QueryState } from "@/components/shared/query-state";
import { SeasonalBanner } from "@/components/shared/seasonal-banner";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import {
  DEFAULT_IDENTITY,
  THEME_PRESETS,
  CURATED_BANNER_PRESETS,
  DISPLAY_FONT_STACK,
  identityStyle,
  monogramOf,
  optimizeImageFile,
  hueToHex,
  hexToHue,
  type DisplayFont,
  type MenuLayout,
  type CornerRadius,
  type SurfaceMood,
  type TenantIdentity,
  type ThemePreset,
} from "@/lib/tenant-theme";
import type { RestaurantSettingsResponse, UpdateRestaurantSettingsRequest } from "@/lib/types";
import { evaluateOpenStatus, OPENING_HOURS_PRESETS } from "@/lib/opening-hours";
import { cn } from "@/lib/utils";

const FONT_OPTIONS: ReadonlyArray<{ id: DisplayFont; label: string; sample: string; desc: string }> = [
  {
    id: "serif",
    label: "Instrument Serif",
    sample: "Arte & Sabor",
    desc: "Artesanal, sofisticada y literaria. Para bistros, cocina de autor y pastas.",
  },
  {
    id: "playfair",
    label: "Playfair Display",
    sample: "Cortes Finos",
    desc: "Imponente, noble y refinada. Ideal para asadores, cortes finos y cavas.",
  },
  {
    id: "grotesk",
    label: "Space Grotesk",
    sample: "Urban Burger",
    desc: "Vibrante, geométrica y con carácter técnico. Smash burgers, breweries y tacos.",
  },
  {
    id: "outfit",
    label: "Outfit",
    sample: "Café & Brunch",
    desc: "Juvenil, limpia y fresca. Cafeterías de especialidad, brunch y repostería.",
  },
  {
    id: "cinzel",
    label: "Cinzel",
    sample: "ALTA COCINA",
    desc: "Romana clásica en mayúsculas majestuosas. Marisquerías finas y cocina mediterránea.",
  },
  {
    id: "sans",
    label: "Geist Sans",
    sample: "Omakase Bar",
    desc: "Limpia, sobria y vanguardista. Sushi bars y alta gastronomía conceptual.",
  },
];

const LAYOUT_OPTIONS: ReadonlyArray<{ id: MenuLayout; label: string; desc: string; icon: typeof LayoutGridIcon }> = [
  {
    id: "grid",
    label: "Grid Visual (2 Cols)",
    desc: "Tarjetas dinámicas con foto destacada y botón de adición rápida. Ideal para fast-casual, tacos y pizzerías.",
    icon: LayoutGridIcon,
  },
  {
    id: "editorial",
    label: "Editorial Gourmet",
    desc: "Fotografía panorámica full-bleed, tipografía refinada y espaciado generoso. Para alta cocina y asadores.",
    icon: BookOpenIcon,
  },
  {
    id: "bistro",
    label: "Carta Bistró Clásica",
    desc: "Lista compacta de una línea con foto sutil y precios alineados. Permite escanear 30 platillos rápidamente.",
    icon: ListIcon,
  },
];

const RADIUS_OPTIONS: ReadonlyArray<{ id: CornerRadius; label: string; px: string; desc: string }> = [
  {
    id: "organic",
    label: "Orgánico",
    px: "24px",
    desc: "Curvas suaves y acogedoras. Cafeterías, brunch y postres.",
  },
  {
    id: "classic",
    label: "Clásico",
    px: "12px",
    desc: "Sobrio y balanceado. Restaurantes italianos y cortes.",
  },
  {
    id: "sharp",
    label: "Vanguardista",
    px: "4px",
    desc: "Líneas rectas y firmes. Dark kitchens y cervecerías.",
  },
];

const MOOD_OPTIONS: ReadonlyArray<{ id: SurfaceMood; label: string; desc: string; swatch: string }> = [
  {
    id: "neutral",
    label: "Neutro Estudio",
    desc: "Lienzo limpio de alto contraste y lectura precisa.",
    swatch: "#ffffff",
  },
  {
    id: "warm_paper",
    label: "Lino / Papel Artesanal",
    desc: "Matiz cálido que evoca cartas impresas en papel de algodón.",
    swatch: "#f7f3ed",
  },
  {
    id: "obsidian",
    label: "Obsidiana Nocturna",
    desc: "Negro azabache profundo con aura de marca para bares y cenas.",
    swatch: "#09090b",
  },
];

export function BrandIdentitySection() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.detail(),
    queryFn: () => api.get<RestaurantSettingsResponse>(endpoints.settings.detail()),
  });

  const saved = settingsQuery.data;

  // Referencias a inputs de archivo ocultos
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  // Estados locales borradores
  const [draftHue, setDraftHue] = useState<number | null>(null);
  const [draftChroma, setDraftChroma] = useState<number | null>(null);
  const [draftHueDark, setDraftHueDark] = useState<number | null>(null);
  const [draftChromaDark, setDraftChromaDark] = useState<number | null>(null);
  const [draftFont, setDraftFont] = useState<DisplayFont | null>(null);
  const [draftMode, setDraftMode] = useState<"light" | "dark" | null>(null);
  const [draftMenuLayout, setDraftMenuLayout] = useState<MenuLayout | null>(null);
  const [draftCornerRadius, setDraftCornerRadius] = useState<CornerRadius | null>(null);
  const [draftSurfaceMood, setDraftSurfaceMood] = useState<SurfaceMood | null>(null);
  const [draftSlogan, setDraftSlogan] = useState<string | null>(null);
  const [draftLogoUrl, setDraftLogoUrl] = useState<string | null>(null);
  const [draftBannerUrl, setDraftBannerUrl] = useState<string | null>(null);
  const [draftTicketFooterMessage, setDraftTicketFooterMessage] = useState<string | null>(null);
  const [draftWifiSsid, setDraftWifiSsid] = useState<string | null>(null);
  const [draftWifiPassword, setDraftWifiPassword] = useState<string | null>(null);
  const [draftTaxId, setDraftTaxId] = useState<string | null>(null);
  const [draftPromoBannerText, setDraftPromoBannerText] = useState<string | null>(null);
  const [draftInstagramHandle, setDraftInstagramHandle] = useState<string | null>(null);
  const [draftWhatsappNumber, setDraftWhatsappNumber] = useState<string | null>(null);
  const [draftStoryText, setDraftStoryText] = useState<string | null>(null);
  const [draftOpeningHours, setDraftOpeningHours] = useState<string | null>(null);
  const [draftAddress, setDraftAddress] = useState<string | null>(null);
  const [draftGoogleMapsUrl, setDraftGoogleMapsUrl] = useState<string | null>(null);
  const [draftPhoneNumber, setDraftPhoneNumber] = useState<string | null>(null);

  // Estados de carga de imagen
  const [isOptimizingLogo, setIsOptimizingLogo] = useState(false);
  const [isOptimizingBanner, setIsOptimizingBanner] = useState(false);
  const [showGallery, setShowGallery] = useState(false);

  // Modo interactivo en la vista previa del teléfono (para probar claro/oscuro)
  const [previewTestMode, setPreviewTestMode] = useState<"light" | "dark" | null>(null);

  // Valores activos resolviendo borrador o valor guardado
  const activeHue = draftHue ?? saved?.brandHue ?? DEFAULT_IDENTITY.hue;
  const activeChroma = draftChroma ?? saved?.brandChroma ?? DEFAULT_IDENTITY.chroma;
  const activeHueDark = draftHueDark ?? saved?.brandHueDark ?? DEFAULT_IDENTITY.hueDark;
  const activeChromaDark = draftChromaDark ?? saved?.brandChromaDark ?? DEFAULT_IDENTITY.chromaDark;
  const activeFont = (draftFont ?? saved?.displayFont ?? DEFAULT_IDENTITY.displayFont) as DisplayFont;
  const activeMode = (draftMode ?? saved?.themeMode ?? DEFAULT_IDENTITY.mode) as "light" | "dark";
  const activeMenuLayout = (draftMenuLayout ?? saved?.menuLayout ?? DEFAULT_IDENTITY.menuLayout) as MenuLayout;
  const activeCornerRadius = (draftCornerRadius ?? saved?.cornerRadius ?? DEFAULT_IDENTITY.cornerRadius) as CornerRadius;
  const activeSurfaceMood = (draftSurfaceMood ?? saved?.surfaceMood ?? DEFAULT_IDENTITY.surfaceMood) as SurfaceMood;
  const activeSlogan = draftSlogan !== null ? draftSlogan : (saved?.slogan ?? "");
  const activeLogoUrl = draftLogoUrl !== null ? draftLogoUrl : (saved?.logoUrl ?? "");
  const activeBannerUrl = draftBannerUrl !== null ? draftBannerUrl : (saved?.bannerUrl ?? "");
  const activeTicketFooterMessage = draftTicketFooterMessage !== null ? draftTicketFooterMessage : (saved?.ticketFooterMessage ?? "");
  const activeWifiSsid = draftWifiSsid !== null ? draftWifiSsid : (saved?.wifiSsid ?? "");
  const activeWifiPassword = draftWifiPassword !== null ? draftWifiPassword : (saved?.wifiPassword ?? "");
  const activeTaxId = draftTaxId !== null ? draftTaxId : (saved?.taxId ?? "");
  const activePromoBannerText = draftPromoBannerText !== null ? draftPromoBannerText : (saved?.promoBannerText ?? "");
  const activeInstagramHandle = draftInstagramHandle !== null ? draftInstagramHandle : (saved?.instagramHandle ?? "");
  const activeWhatsappNumber = draftWhatsappNumber !== null ? draftWhatsappNumber : (saved?.whatsappNumber ?? "");
  const activeStoryText = draftStoryText !== null ? draftStoryText : (saved?.storyText ?? "");
  const activeOpeningHours = draftOpeningHours !== null ? draftOpeningHours : (saved?.openingHours ?? "");
  const activeAddress = draftAddress !== null ? draftAddress : (saved?.address ?? "");
  const activeGoogleMapsUrl = draftGoogleMapsUrl !== null ? draftGoogleMapsUrl : (saved?.googleMapsUrl ?? "");
  const activePhoneNumber = draftPhoneNumber !== null ? draftPhoneNumber : (saved?.phoneNumber ?? "");

  const currentIdentity: TenantIdentity = useMemo(
    () => ({
      hue: activeHue,
      chroma: activeChroma,
      hueDark: activeHueDark,
      chromaDark: activeChromaDark,
      mode: activeMode,
      displayFont: activeFont,
      menuLayout: activeMenuLayout,
      cornerRadius: activeCornerRadius,
      surfaceMood: activeSurfaceMood,
      slogan: activeSlogan,
      logoUrl: activeLogoUrl,
      bannerUrl: activeBannerUrl,
      ticketFooterMessage: activeTicketFooterMessage,
      wifiSsid: activeWifiSsid,
      wifiPassword: activeWifiPassword,
      taxId: activeTaxId,
      promoBannerText: activePromoBannerText,
      instagramHandle: activeInstagramHandle,
      whatsappNumber: activeWhatsappNumber,
      storyText: activeStoryText,
      openingHours: activeOpeningHours,
      address: activeAddress,
      googleMapsUrl: activeGoogleMapsUrl,
      phoneNumber: activePhoneNumber,
    }),
    [
      activeHue,
      activeChroma,
      activeHueDark,
      activeChromaDark,
      activeMode,
      activeFont,
      activeMenuLayout,
      activeCornerRadius,
      activeSurfaceMood,
      activeSlogan,
      activeLogoUrl,
      activeBannerUrl,
      activeTicketFooterMessage,
      activeWifiSsid,
      activeWifiPassword,
      activeTaxId,
      activePromoBannerText,
      activeInstagramHandle,
      activeWhatsappNumber,
      activeStoryText,
      activeOpeningHours,
      activeAddress,
      activeGoogleMapsUrl,
      activePhoneNumber,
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
    draftMenuLayout !== null ||
    draftCornerRadius !== null ||
    draftSurfaceMood !== null ||
    draftSlogan !== null ||
    draftLogoUrl !== null ||
    draftBannerUrl !== null ||
    draftTicketFooterMessage !== null ||
    draftWifiSsid !== null ||
    draftWifiPassword !== null ||
    draftTaxId !== null ||
    draftPromoBannerText !== null ||
    draftInstagramHandle !== null ||
    draftWhatsappNumber !== null ||
    draftStoryText !== null ||
    draftOpeningHours !== null ||
    draftAddress !== null ||
    draftGoogleMapsUrl !== null ||
    draftPhoneNumber !== null;

  const saveMutation = useMutation({
    mutationFn: (body: UpdateRestaurantSettingsRequest) =>
      api.patch<RestaurantSettingsResponse>(endpoints.settings.update(), body),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.settings.detail(), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.settings.detail() });
      // Limpiar borradores
      setDraftHue(null);
      setDraftChroma(null);
      setDraftHueDark(null);
      setDraftChromaDark(null);
      setDraftFont(null);
      setDraftMode(null);
      setDraftMenuLayout(null);
      setDraftCornerRadius(null);
      setDraftSurfaceMood(null);
      setDraftSlogan(null);
      setDraftLogoUrl(null);
      setDraftBannerUrl(null);
      setDraftTicketFooterMessage(null);
      setDraftWifiSsid(null);
      setDraftWifiPassword(null);
      setDraftTaxId(null);
      setDraftPromoBannerText(null);
      setDraftInstagramHandle(null);
      setDraftWhatsappNumber(null);
      setDraftStoryText(null);
      setDraftOpeningHours(null);
      setDraftAddress(null);
      setDraftGoogleMapsUrl(null);
      setDraftPhoneNumber(null);

      // Refrescar sesión para actualizar layout del personal inmediatamente
      queryClient.invalidateQueries({ queryKey: queryKeys.session.me() });
      toast.success("Identidad y estética de marca actualizada.");
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : "Error al guardar la identidad de marca.";
      toast.error(msg);
    },
  });

  const handleApplyPreset = (preset: ThemePreset) => {
    setDraftHue(preset.identity.hue);
    setDraftChroma(preset.identity.chroma);
    setDraftHueDark(preset.identity.hueDark);
    setDraftChromaDark(preset.identity.chromaDark);
    setDraftFont(preset.identity.displayFont);
    setDraftMode(preset.identity.mode);
    setDraftMenuLayout(preset.identity.menuLayout);
    setDraftCornerRadius(preset.identity.cornerRadius);
    setDraftSurfaceMood(preset.identity.surfaceMood);
    toast.info(`Preset aplicado: "${preset.name}"`);
  };

  const handleResetToSaved = () => {
    setDraftHue(null);
    setDraftChroma(null);
    setDraftHueDark(null);
    setDraftChromaDark(null);
    setDraftFont(null);
    setDraftMode(null);
    setDraftMenuLayout(null);
    setDraftCornerRadius(null);
    setDraftSurfaceMood(null);
    setDraftSlogan(null);
    setDraftLogoUrl(null);
    setDraftBannerUrl(null);
    setDraftTicketFooterMessage(null);
    setDraftWifiSsid(null);
    setDraftWifiPassword(null);
    setDraftTaxId(null);
    setDraftPromoBannerText(null);
    setDraftInstagramHandle(null);
    setDraftWhatsappNumber(null);
    setDraftStoryText(null);
    setDraftOpeningHours(null);
    setDraftAddress(null);
    setDraftGoogleMapsUrl(null);
    setDraftPhoneNumber(null);
  };

  const handleSave = () => {
    saveMutation.mutate({
      brandHue: activeHue,
      brandChroma: activeChroma,
      brandHueDark: activeHueDark,
      brandChromaDark: activeChromaDark,
      themeMode: activeMode,
      displayFont: activeFont,
      menuLayout: activeMenuLayout,
      cornerRadius: activeCornerRadius,
      surfaceMood: activeSurfaceMood,
      slogan: activeSlogan.trim(),
      logoUrl: activeLogoUrl.trim(),
      bannerUrl: activeBannerUrl.trim(),
      ticketFooterMessage: activeTicketFooterMessage.trim(),
      wifiSsid: activeWifiSsid.trim(),
      wifiPassword: activeWifiPassword.trim(),
      taxId: activeTaxId.trim(),
      promoBannerText: activePromoBannerText.trim(),
      instagramHandle: activeInstagramHandle.trim(),
      whatsappNumber: activeWhatsappNumber.trim(),
      storyText: activeStoryText.trim(),
      openingHours: activeOpeningHours.trim(),
      address: activeAddress.trim(),
      googleMapsUrl: activeGoogleMapsUrl.trim(),
      phoneNumber: activePhoneNumber.trim(),
    });
  };

  // Manejador de subida de logotipo
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Por favor selecciona un archivo de imagen válido.");
      return;
    }

    try {
      setIsOptimizingLogo(true);
      const optimized = await optimizeImageFile(file, 600, 600, 0.88);
      setDraftLogoUrl(optimized);
      toast.success("Logotipo cargado y optimizado con éxito.");
    } catch {
      toast.error("No se pudo procesar la imagen del logotipo.");
    } finally {
      setIsOptimizingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  // Manejador de subida de portada / banner
  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Por favor selecciona un archivo de imagen válido.");
      return;
    }

    try {
      setIsOptimizingBanner(true);
      const optimized = await optimizeImageFile(file, 1400, 700, 0.82);
      setDraftBannerUrl(optimized);
      toast.success("Portada cargada y optimizada con éxito.");
    } catch {
      toast.error("No se pudo procesar la imagen de portada.");
    } finally {
      setIsOptimizingBanner(false);
      if (bannerInputRef.current) bannerInputRef.current.value = "";
    }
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
                    Personaliza paleta, tipografía, imágenes, layout de la carta y geometría visual.
                    Se refleja en tiempo real en el menú QR del comensal y en las pantallas de tu equipo.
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
                  <span className="text-xs text-muted-foreground">Paletas y geometrías armónicas</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {THEME_PRESETS.map((preset) => {
                    const isSelected =
                      activeHue === preset.identity.hue &&
                      activeFont === preset.identity.displayFont &&
                      activeMode === preset.identity.mode &&
                      activeMenuLayout === preset.identity.menuLayout &&
                      activeCornerRadius === preset.identity.cornerRadius;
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

                {/* Selector Libre de Color HEX & Saturación */}
                <div className="p-3.5 rounded-xl border bg-muted/20 space-y-3 mt-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                      <PipetteIcon className="w-3.5 h-3.5 text-brand" />
                      Color de Marca Libre (HEX / Cuentagotas)
                    </Label>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      Color: {activeHue}° · Chroma: {activeChroma.toFixed(2)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {/* Cuentagotas y Código Hex */}
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={hueToHex(activeHue)}
                        onChange={(e) => {
                          const h = hexToHue(e.target.value);
                          setDraftHue(h);
                          setDraftHueDark(h);
                        }}
                        className="size-9 rounded-lg cursor-pointer border border-border bg-transparent p-0.5 shadow-xs"
                        title="Seleccionar color con cuentagotas"
                      />
                      <Input
                        type="text"
                        value={hueToHex(activeHue).toUpperCase()}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.startsWith("#") && (val.length === 4 || val.length === 7)) {
                            const h = hexToHue(val);
                            setDraftHue(h);
                            setDraftHueDark(h);
                          }
                        }}
                        className="w-24 font-mono text-xs uppercase h-9"
                        placeholder="#C86D3B"
                        maxLength={7}
                      />
                    </div>

                    {/* Deslizador de Tono Hue */}
                    <div className="flex-1 min-w-[160px] space-y-1">
                      <div className="flex justify-between text-[10px] text-muted-foreground">
                        <span>Rueda Cromática</span>
                        <span className="font-mono">{activeHue}°</span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="360"
                        value={activeHue}
                        onChange={(e) => {
                          const h = Number(e.target.value);
                          setDraftHue(h);
                          setDraftHueDark(h);
                        }}
                        className="w-full h-2 rounded-lg cursor-pointer accent-brand"
                        style={{
                          background:
                            "linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)",
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Subida de Imágenes Real (Logotipo y Portada) */}
              <div className="space-y-4 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-brand" />
                    Imágenes de Identidad (Logo & Portada)
                  </Label>
                  <span className="text-xs text-muted-foreground">Arrastra o sube tus imágenes</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Tarjeta de Logotipo */}
                  <div className="p-3.5 rounded-xl border bg-muted/20 flex flex-col justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {activeLogoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={activeLogoUrl}
                          alt="Logo preview"
                          className="size-12 rounded-lg object-contain bg-white border p-1 shadow-xs shrink-0"
                        />
                      ) : (
                        <div
                          className="size-12 rounded-lg flex items-center justify-center font-bold text-lg text-brand-foreground shadow-xs shrink-0 bg-brand"
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          {monogramOf(saved?.name)}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold leading-tight">Logotipo Oficial</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {activeLogoUrl ? "Imagen cargada" : "Monograma automático"}
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="file"
                        ref={logoInputRef}
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="flex-1 text-xs h-8"
                        disabled={isOptimizingLogo}
                        onClick={() => logoInputRef.current?.click()}
                      >
                        <UploadCloudIcon className="w-3.5 h-3.5 mr-1" />
                        {isOptimizingLogo ? "Optimizando..." : "Subir Logo"}
                      </Button>
                      {activeLogoUrl && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-xs h-8 text-destructive hover:text-destructive px-2"
                          onClick={() => setDraftLogoUrl("")}
                        >
                          <XIcon className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Tarjeta de Portada / Banner */}
                  <div className="p-3.5 rounded-xl border bg-muted/20 flex flex-col justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {activeBannerUrl ? (
                        <div className="h-12 w-16 rounded-lg overflow-hidden border bg-neutral-900 shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={activeBannerUrl}
                            alt="Banner preview"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="h-12 w-16 rounded-lg border bg-gradient-to-r from-brand/20 to-brand/40 flex items-center justify-center shrink-0">
                          <ImageIcon className="w-5 h-5 text-brand" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold leading-tight">Portada de Menú</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {activeBannerUrl ? "Portada activa" : "Gradiente de marca"}
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="file"
                        ref={bannerInputRef}
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleBannerUpload}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="flex-1 text-xs h-8"
                        disabled={isOptimizingBanner}
                        onClick={() => bannerInputRef.current?.click()}
                      >
                        <UploadCloudIcon className="w-3.5 h-3.5 mr-1" />
                        {isOptimizingBanner ? "Optimizando..." : "Subir Foto"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-xs h-8 px-2.5"
                        onClick={() => setShowGallery(!showGallery)}
                      >
                        <SparklesIcon className="w-3.5 h-3.5 mr-1 text-amber-500" />
                        Galería
                      </Button>
                      {activeBannerUrl && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-xs h-8 text-destructive hover:text-destructive px-2"
                          onClick={() => setDraftBannerUrl("")}
                        >
                          <XIcon className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Galería Desplegable de Portadas Curadas */}
                {showGallery && (
                  <div className="p-4 rounded-xl border bg-muted/40 space-y-3 animate-in fade-in-50 duration-200">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-foreground">
                        Selecciona una portada gastronómica profesional (1-clic):
                      </p>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 text-xs"
                        onClick={() => setShowGallery(false)}
                      >
                        Cerrar galería
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {CURATED_BANNER_PRESETS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setDraftBannerUrl(item.url);
                            toast.info(`Portada seleccionada: ${item.name}`);
                          }}
                          className={cn(
                            "group relative rounded-lg overflow-hidden border text-left h-20 transition-all active:scale-95",
                            activeBannerUrl === item.url
                              ? "ring-2 ring-brand border-brand"
                              : "border-border hover:border-brand/60",
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={item.url}
                            alt={item.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-1.5 flex flex-col justify-end">
                            <span className="text-[10px] font-bold text-white leading-tight">
                              {item.name}
                            </span>
                            <span className="text-[8px] text-neutral-300 truncate">
                              {item.category}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Arquetipo de Layout de la Carta */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <LayoutGridIcon className="w-4 h-4 text-brand" />
                    Arquetipo de exhibición del menú QR
                  </Label>
                  <span className="text-xs text-muted-foreground">Estructura visual comensal</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {LAYOUT_OPTIONS.map((layout) => {
                    const isSelected = activeMenuLayout === layout.id;
                    const Icon = layout.icon;
                    return (
                      <button
                        key={layout.id}
                        type="button"
                        onClick={() => setDraftMenuLayout(layout.id)}
                        className={cn(
                          "p-3 rounded-lg border text-left transition-all flex flex-col justify-between gap-2 hover:border-brand/60",
                          isSelected
                            ? "border-brand bg-brand-tint/20 ring-1 ring-brand"
                            : "border-border hover:bg-muted/50",
                        )}
                      >
                        <div className="flex items-center justify-between w-full">
                          <div className="flex items-center gap-1.5 font-semibold text-xs text-foreground">
                            <Icon className="w-3.5 h-3.5 text-brand" />
                            {layout.label}
                          </div>
                          {isSelected && <CheckIcon className="w-3.5 h-3.5 text-brand" />}
                        </div>
                        <p className="text-[10px] text-muted-foreground leading-snug">{layout.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Geometría de Esquinas y Atmósfera de Fondo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
                {/* Geometría de esquinas */}
                <div className="space-y-2.5">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <SquareIcon className="w-3.5 h-3.5 text-muted-foreground" />
                    Estilo de contornos (Radios)
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {RADIUS_OPTIONS.map((r) => {
                      const isSelected = activeCornerRadius === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setDraftCornerRadius(r.id)}
                          className={cn(
                            "p-2 rounded-lg border text-center transition-all text-xs flex flex-col items-center gap-1",
                            isSelected
                              ? "border-brand bg-brand-tint/20 ring-1 ring-brand font-bold"
                              : "border-border hover:bg-muted/50 text-muted-foreground",
                          )}
                        >
                          <span className="text-[11px] font-medium">{r.label}</span>
                          <span className="text-[9px] text-muted-foreground">{r.px}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Atmósfera de fondo */}
                <div className="space-y-2.5">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <PaletteIcon className="w-3.5 h-3.5 text-muted-foreground" />
                    Atmósfera del fondo
                  </Label>
                  <div className="grid grid-cols-3 gap-2">
                    {MOOD_OPTIONS.map((m) => {
                      const isSelected = activeSurfaceMood === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setDraftSurfaceMood(m.id)}
                          className={cn(
                            "p-2 rounded-lg border text-center transition-all text-xs flex flex-col items-center gap-1",
                            isSelected
                              ? "border-brand bg-brand-tint/20 ring-1 ring-brand font-bold"
                              : "border-border hover:bg-muted/50 text-muted-foreground",
                          )}
                        >
                          <span
                            className="size-3 rounded-full border shadow-xs"
                            style={{ backgroundColor: m.swatch }}
                            aria-hidden
                          />
                          <span className="text-[10px] leading-tight truncate">{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 5. Tono de Color OKLCH Slider */}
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
                    onChange={(e) => {
                      const nextHue = Number(e.target.value);
                      setDraftHue(nextHue);
                      setDraftHueDark(nextHue);
                    }}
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

              {/* 6. Selección de Tipografía */}
              <div className="space-y-3 pt-2 border-t">
                <Label className="text-sm font-semibold flex items-center gap-1.5">
                  <TypeIcon className="w-4 h-4 text-muted-foreground" />
                  Tipografía para títulos y encabezados
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {FONT_OPTIONS.map((font) => {
                    const isSelected = activeFont === font.id;
                    return (
                      <button
                        key={font.id}
                        type="button"
                        onClick={() => setDraftFont(font.id)}
                        className={cn(
                          "p-3 rounded-lg border text-left transition-all flex flex-col justify-between gap-2.5 hover:border-brand/60",
                          isSelected
                            ? "border-brand bg-brand-tint/20 ring-1 ring-brand"
                            : "border-border hover:bg-muted/50",
                        )}
                      >
                        <div>
                          <div
                            className="text-[17px] font-semibold leading-none text-foreground"
                            style={{ fontFamily: DISPLAY_FONT_STACK[font.id] }}
                          >
                            {font.label}
                          </div>
                          <div
                            className="text-xs text-brand font-medium mt-1.5"
                            style={{ fontFamily: DISPLAY_FONT_STACK[font.id] }}
                          >
                            &ldquo;{font.sample}&rdquo;
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug">{font.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 7. Modo de Apertura y Eslogan */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-sm font-semibold">Modo visual base</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Preferencia de apertura en dispositivos de comensales.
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

                <div className="pt-2">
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
              </div>

              {/* 8. Personalización de Tickets Térmicos & Datos Fiscales */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <ReceiptTextIcon className="w-4 h-4 text-brand" />
                    Comprobantes & Tickets de Cobro (80mm / 58mm)
                  </Label>
                  <span className="text-xs text-muted-foreground">Caja e impresoras de sala</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="tax-id" className="text-xs text-muted-foreground">
                      Identificación Fiscal (RFC / NIT / CIF)
                    </Label>
                    <Input
                      id="tax-id"
                      placeholder="Ej. CAL090815XYZ"
                      value={activeTaxId}
                      onChange={(e) => setDraftTaxId(e.target.value)}
                      maxLength={64}
                      className="mt-1 uppercase font-mono text-xs"
                    />
                  </div>

                  <div>
                    <Label htmlFor="ticket-footer" className="text-xs text-muted-foreground">
                      Mensaje de Despedida al Pie del Ticket
                    </Label>
                    <Input
                      id="ticket-footer"
                      placeholder="Ej. ¡Gracias por tu visita! Síguenos en @elcallejon9"
                      value={activeTicketFooterMessage}
                      onChange={(e) => setDraftTicketFooterMessage(e.target.value)}
                      maxLength={500}
                      className="mt-1 text-xs"
                    />
                  </div>
                </div>

                {/* Red Wi-Fi para Clientes */}
                <div className="p-3 rounded-lg border bg-muted/20 space-y-2">
                  <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <WifiIcon className="w-3.5 h-3.5 text-brand" />
                    Datos de Red Wi-Fi para Clientes (Impreso en Ticket y Menú QR)
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[11px] text-muted-foreground">Nombre de Red (SSID)</span>
                      <Input
                        id="wifi-ssid"
                        placeholder="Ej. Callejon9_Clientes"
                        value={activeWifiSsid}
                        onChange={(e) => setDraftWifiSsid(e.target.value)}
                        maxLength={128}
                        className="mt-0.5 text-xs h-8"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] text-muted-foreground">Contraseña de Red</span>
                      <Input
                        id="wifi-password"
                        placeholder="Ej. papasricas2026"
                        value={activeWifiPassword}
                        onChange={(e) => setDraftWifiPassword(e.target.value)}
                        maxLength={128}
                        className="mt-0.5 text-xs h-8"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 9. Promociones en Vivo & Redes Sociales en Menú QR */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <MegaphoneIcon className="w-4 h-4 text-amber-500" />
                    Promociones en Vivo & Redes Sociales
                  </Label>
                  <span className="text-xs text-muted-foreground">Visibles en el Menú QR del Comensal</span>
                </div>

                <div>
                  <Label htmlFor="promo-banner" className="text-xs text-muted-foreground">
                    Banner de Anuncio Destacado (Cinta Superior en Menú Móvil)
                  </Label>
                  <Input
                    id="promo-banner"
                    placeholder="Ej. 🎉 Hoy 2x1 en cócteles de la casa de 18:00 a 20:00 h"
                    value={activePromoBannerText}
                    onChange={(e) => setDraftPromoBannerText(e.target.value)}
                    maxLength={255}
                    className="mt-1 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="instagram-handle" className="text-xs text-muted-foreground">
                      Instagram del Restaurante
                    </Label>
                    <Input
                      id="instagram-handle"
                      placeholder="Ej. @elcallejon9"
                      value={activeInstagramHandle}
                      onChange={(e) => setDraftInstagramHandle(e.target.value)}
                      maxLength={128}
                      className="mt-1 text-xs"
                    />
                  </div>
                  <div>
                    <Label htmlFor="whatsapp-number" className="text-xs text-muted-foreground">
                      WhatsApp de Atención / Reservas
                    </Label>
                    <Input
                      id="whatsapp-number"
                      placeholder="Ej. +52 998 123 4567"
                      value={activeWhatsappNumber}
                      onChange={(e) => setDraftWhatsappNumber(e.target.value)}
                      maxLength={64}
                      className="mt-1 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* 10. Micro-sitio / Portada Pública del Restaurante (/m/[slug]) */}
              <div className="space-y-3 pt-2 border-t">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Label className="text-sm font-semibold flex items-center gap-1.5">
                      <GlobeIcon className="w-4 h-4 text-brand" />
                      Micro-sitio y Portada Pública
                    </Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Tu página oficial para compartir en bio de Instagram, WhatsApp y Google Maps.
                    </p>
                  </div>
                  {saved?.slug && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => {
                          const url =
                            typeof window !== "undefined"
                              ? `${window.location.origin}/m/${saved.slug}`
                              : `/m/${saved.slug}`;
                          navigator.clipboard?.writeText(url);
                          toast.success("Enlace del micro-sitio copiado al portapapeles.");
                        }}
                      >
                        <CopyIcon className="w-3 h-3 mr-1" />
                        Copiar link
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-[11px] border-brand/40 text-brand hover:bg-brand/10"
                        asChild
                      >
                        <a href={`/m/${saved.slug}`} target="_blank" rel="noopener noreferrer">
                          <ExternalLinkIcon className="w-3 h-3 mr-1" />
                          Ver /m/{saved.slug}
                        </a>
                      </Button>
                    </div>
                  )}
                </div>

                <div>
                  <Label htmlFor="microsite-story" className="text-xs text-muted-foreground">
                    Nuestra Historia / Bienvenida
                  </Label>
                  <textarea
                    id="microsite-story"
                    rows={3}
                    maxLength={1200}
                    placeholder="Cuenta la esencia de tu cocina, tus ingredientes o tu ambiente. Ej. Desde 2018 cocinando al carbón con ingredientes locales de temporada..."
                    value={activeStoryText}
                    onChange={(e) => setDraftStoryText(e.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-y"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="opening-hours" className="text-xs text-muted-foreground flex items-center gap-1">
                        <ClockIcon className="w-3 h-3" /> Horario de Atención
                      </Label>
                      {(() => {
                        const liveStatus = evaluateOpenStatus(activeOpeningHours, saved?.timezone);
                        if (liveStatus.isOpen === null) return null;
                        return (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border",
                              liveStatus.isOpen
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                liveStatus.isOpen ? "bg-emerald-500" : "bg-rose-500",
                              )}
                            />
                            {liveStatus.badgeLabel}
                          </span>
                        );
                      })()}
                    </div>
                    <Input
                      id="opening-hours"
                      placeholder="Ej. Mar–Dom · 13:00 a 23:00"
                      value={activeOpeningHours}
                      onChange={(e) => setDraftOpeningHours(e.target.value)}
                      maxLength={255}
                      className="mt-1 text-xs"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {OPENING_HOURS_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setDraftOpeningHours(preset.value)}
                          className="rounded-md border border-border bg-muted/40 hover:bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="phone-number" className="text-xs text-muted-foreground flex items-center gap-1">
                      <PhoneIcon className="w-3 h-3" /> Teléfono / Reservaciones
                    </Label>
                    <Input
                      id="phone-number"
                      placeholder="Ej. +52 55 1234 5678"
                      value={activePhoneNumber}
                      onChange={(e) => setDraftPhoneNumber(e.target.value)}
                      maxLength={64}
                      className="mt-1 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="restaurant-address" className="text-xs text-muted-foreground flex items-center gap-1">
                      <MapPinIcon className="w-3 h-3" /> Dirección Física
                    </Label>
                    <Input
                      id="restaurant-address"
                      placeholder="Ej. Av. Reforma 240, Col. Centro"
                      value={activeAddress}
                      onChange={(e) => setDraftAddress(e.target.value)}
                      maxLength={255}
                      className="mt-1 text-xs"
                    />
                  </div>
                  <div>
                    <Label htmlFor="google-maps-url" className="text-xs text-muted-foreground">
                      Enlace de Google Maps (&ldquo;Cómo llegar&rdquo;)
                    </Label>
                    <Input
                      id="google-maps-url"
                      placeholder="https://maps.google.com/?q=..."
                      value={activeGoogleMapsUrl}
                      onChange={(e) => setDraftGoogleMapsUrl(e.target.value)}
                      maxLength={500}
                      className="mt-1 text-xs"
                    />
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
                  size="sm"
                  onClick={handleSave}
                  disabled={!hasChanges || saveMutation.isPending}
                  className="bg-brand hover:bg-brand/90 text-brand-foreground font-semibold px-5"
                >
                  {saveMutation.isPending ? "Guardando..." : "Guardar identidad de marca"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Columna derecha: Maqueta Smartphone en Vivo (5 cols) */}
        <div className="lg:col-span-5 sticky top-6">
          <Card className="border-border shadow-lg overflow-hidden">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <SmartphoneIcon className="w-4 h-4 text-brand" />
                  <span className="text-xs font-bold tracking-tight">
                    Previsualización Comensal (Menú QR)
                  </span>
                </div>
                {/* Conmutador de prueba para la maqueta */}
                <div className="flex items-center gap-1 bg-muted rounded-md p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewTestMode("light")}
                    className={cn(
                      "p-1 rounded transition-colors",
                      simulatedPhoneMode === "light"
                        ? "bg-background text-foreground shadow-xs font-bold"
                        : "text-muted-foreground",
                    )}
                    title="Simular comensal en modo claro"
                  >
                    <SunIcon className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTestMode("dark")}
                    className={cn(
                      "p-1 rounded transition-colors",
                      simulatedPhoneMode === "dark"
                        ? "bg-background text-foreground shadow-xs font-bold"
                        : "text-muted-foreground",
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
                data-tenant-theme={
                  activeSurfaceMood === "obsidian" || simulatedPhoneMode === "dark" ? "dark" : "light"
                }
                style={previewStyle}
                className={cn(
                  "relative mx-auto rounded-3xl border-4 border-neutral-800 shadow-2xl overflow-hidden max-w-[320px] transition-colors",
                  activeSurfaceMood === "obsidian" || simulatedPhoneMode === "dark"
                    ? "bg-[#09090b] text-neutral-100"
                    : activeSurfaceMood === "warm_paper"
                    ? "bg-[#f7f3ed] text-[#2c2621]"
                    : "bg-white text-neutral-900",
                )}
              >
                {/* Bocina / Isla dinámica del teléfono */}
                <div className="h-4 bg-neutral-800 flex justify-center items-center">
                  <div className="w-16 h-1.5 bg-neutral-950 rounded-full" />
                </div>

                {/* Banner de portada si existe */}
                {activeBannerUrl ? (
                  <div className="h-24 w-full overflow-hidden relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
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
                    className="h-14 w-full opacity-40"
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
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeLogoUrl}
                        alt="Logo"
                        className="size-9 rounded-lg object-contain bg-white border p-0.5 shadow-xs"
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

                  {/* Banner estacional temporal si está activo */}
                  {saved?.seasonalTheme && (
                    <SeasonalBanner
                      seasonalTheme={saved.seasonalTheme}
                      compact
                      className="mt-2 rounded-md"
                    />
                  )}

                  {/* Banner promocional destacado si existe */}
                  {activePromoBannerText && (
                    <div className="mt-2 py-1 px-2 rounded-md bg-brand/15 border border-brand/30 flex items-center gap-1.5 text-[10px] text-brand font-medium">
                      <MegaphoneIcon className="size-3 shrink-0" />
                      <span className="truncate">{activePromoBannerText}</span>
                    </div>
                  )}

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

                  {/* Platillos de muestra en el teléfono según el Arquetipo de Layout */}
                  <div className="mt-3">
                    {activeMenuLayout === "editorial" ? (
                      /* Layout EDITORIAL: Tarjeta grande envolvente full-width */
                      <div
                        className="border overflow-hidden shadow-sm relative group"
                        style={{
                          borderRadius: "var(--card-radius)",
                          borderColor: simulatedPhoneMode === "dark" ? "#262626" : "#e5e5e5",
                        }}
                      >
                        <div className="h-28 w-full relative bg-neutral-800">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src="https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80"
                            alt="Rib Eye"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute top-2 left-2 text-[9px] font-black uppercase tracking-wider bg-black/60 text-white backdrop-blur px-2 py-0.5 rounded-full">
                            Especial del Chef
                          </span>
                        </div>
                        <div className="p-2.5 bg-inherit">
                          <h4
                            className="font-bold text-sm leading-tight"
                            style={{ fontFamily: "var(--font-display-family)" }}
                          >
                            Rib Eye con Mantequilla de Romero
                          </h4>
                          <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">
                            Corte seleccionado de 400g cocinado a la leña, servido con puré rústico.
                          </p>
                          <div className="mt-2 flex items-center justify-between">
                            <span
                              className="font-black text-sm"
                              style={{ color: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                            >
                              $340.00 MXN
                            </span>
                            <button
                              type="button"
                              className="px-2.5 py-1 text-[10px] font-bold text-brand-foreground shadow-xs"
                              style={{
                                backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})`,
                                borderRadius: "calc(var(--card-radius) * 0.5)",
                              }}
                            >
                              + Agregar
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : activeMenuLayout === "bistro" ? (
                      /* Layout BISTRÓ: Lista compacta tradicional de una línea */
                      <div className="space-y-2">
                        {[
                          {
                            name: "Café Latte de Origen",
                            desc: "Espresso doble con leche texturizada",
                            price: "$65.00",
                            img: "https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=200&q=80",
                          },
                          {
                            name: "Croissant de Mantequilla",
                            desc: "Hojaldre artesanal francés horneado al día",
                            price: "$55.00",
                            img: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=200&q=80",
                          },
                        ].map((dish, i) => (
                          <div
                            key={i}
                            className="p-2 border flex items-center justify-between gap-2.5 shadow-xs"
                            style={{
                              borderRadius: "var(--card-radius)",
                              borderColor: simulatedPhoneMode === "dark" ? "#262626" : "#e5e5e5",
                              backgroundColor: simulatedPhoneMode === "dark" ? "#141416" : "#ffffff",
                            }}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={dish.img}
                              alt={dish.name}
                              className="size-10 rounded-md object-cover shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className="font-semibold text-xs leading-tight truncate"
                                style={{ fontFamily: "var(--font-display-family)" }}
                              >
                                {dish.name}
                              </p>
                              <p className="text-[9px] text-muted-foreground truncate">{dish.desc}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <span
                                className="font-bold text-xs block"
                                style={{ color: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                              >
                                {dish.price}
                              </span>
                              <button
                                type="button"
                                className="text-[9px] font-bold text-brand-foreground px-1.5 py-0.5 mt-0.5 rounded"
                                style={{ backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      /* Layout GRID (Default): 2 tarjetas dinámicas */
                      <div className="space-y-2">
                        <div
                          className="p-2 border flex items-center justify-between gap-2 shadow-xs"
                          style={{
                            borderRadius: "var(--card-radius)",
                            borderColor: simulatedPhoneMode === "dark" ? "#262626" : "#e5e5e5",
                            backgroundColor: simulatedPhoneMode === "dark" ? "#141416" : "#ffffff",
                          }}
                        >
                          <div className="min-w-0 flex-1">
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
                            className="px-2 py-1 text-[10px] font-semibold shrink-0 text-brand-foreground shadow-xs"
                            style={{
                              backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})`,
                              borderRadius: "calc(var(--card-radius) * 0.4)",
                            }}
                          >
                            + Agregar
                          </button>
                        </div>

                        <div
                          className="p-2 border flex items-center justify-between gap-2 shadow-xs"
                          style={{
                            borderRadius: "var(--card-radius)",
                            borderColor: simulatedPhoneMode === "dark" ? "#262626" : "#e5e5e5",
                            backgroundColor: simulatedPhoneMode === "dark" ? "#141416" : "#ffffff",
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <div
                              className="font-semibold text-xs leading-tight"
                              style={{ fontFamily: "var(--font-display-family)" }}
                            >
                              Cerveza IPA Artesanal
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                              Lúpulo fresco, notas cítricas 355ml
                            </div>
                            <div
                              className="text-xs font-bold mt-1"
                              style={{ color: `oklch(0.52 ${activeChroma} ${activeHue})` }}
                            >
                              $85.00
                            </div>
                          </div>
                          <button
                            type="button"
                            className="px-2 py-1 text-[10px] font-semibold shrink-0 text-brand-foreground shadow-xs"
                            style={{
                              backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})`,
                              borderRadius: "calc(var(--card-radius) * 0.4)",
                            }}
                          >
                            + Agregar
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Redes y Wi-Fi en simulador */}
                    {(activeInstagramHandle || activeWhatsappNumber || activeWifiSsid) && (
                      <div className="mt-2.5 pt-1.5 border-t border-border/40 text-[9px] text-muted-foreground flex flex-wrap gap-2 items-center justify-between">
                        {activeInstagramHandle && <span className="truncate">📷 {activeInstagramHandle}</span>}
                        {activeWifiSsid && <span className="truncate">📶 Wi-Fi: {activeWifiSsid}</span>}
                      </div>
                    )}
                  </div>
                </div>

                {/* Botón flotante simulado en el teléfono */}
                <div className="p-3 pt-2">
                  <div
                    className="w-full h-9 flex items-center justify-between px-3 text-xs font-bold shadow-md text-brand-foreground"
                    style={{
                      backgroundColor: `oklch(0.52 ${activeChroma} ${activeHue})`,
                      borderRadius: "var(--card-radius)",
                    }}
                  >
                    <span className="flex items-center gap-1.5">
                      <ShoppingBagIcon className="w-3.5 h-3.5" />
                      <span>Ver Comanda (1)</span>
                    </span>
                    <span>$165.00</span>
                  </div>
                </div>

                {/* Barra de inicio del teléfono */}
                <div className="h-4 flex justify-center items-center pb-1">
                  <div
                    className={cn(
                      "w-24 h-1 rounded-full",
                      simulatedPhoneMode === "dark" ? "bg-neutral-700" : "bg-neutral-300",
                    )}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </QueryState>
  );
}
