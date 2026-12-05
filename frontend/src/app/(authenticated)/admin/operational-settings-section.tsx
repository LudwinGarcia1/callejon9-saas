"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import {
  BellRingIcon,
  CheckIcon,
  ClockIcon,
  CoinsIcon,
  CopyIcon,
  ExternalLinkIcon,
  GlobeIcon,
  PercentIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  StarIcon,
  TruckIcon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import {
  SUPPORTED_CURRENCIES,
  TIP_PRESET_TEMPLATES,
  formatCurrency,
  parseTipPresets,
} from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { playKitchenOrderChime, playWaiterCallChime } from "@/lib/sound-alerts";
import type {
  CurrencyCode,
  RestaurantSettingsResponse,
  UpdateRestaurantSettingsRequest,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const KDS_THRESHOLD_PRESETS = [
  { id: "cafe", label: "Cafetería / Rápido", warning: 5, critical: 10 },
  { id: "standard", label: "Restaurante Estándar", warning: 15, critical: 25 },
  { id: "steakhouse", label: "Asador / Cortes", warning: 20, critical: 35 },
] as const;

export function OperationalSettingsSection() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.detail(),
    queryFn: () => api.get<RestaurantSettingsResponse>(endpoints.settings.detail()),
  });

  const saved = settingsQuery.data;

  const [draftWarning, setDraftWarning] = useState<number | null>(null);
  const [draftCritical, setDraftCritical] = useState<number | null>(null);
  const [draftKitchenSound, setDraftKitchenSound] = useState<boolean | null>(null);
  const [draftWaiterSound, setDraftWaiterSound] = useState<boolean | null>(null);
  const [draftReviewsUrl, setDraftReviewsUrl] = useState<string | null>(null);
  const [draftCurrency, setDraftCurrency] = useState<CurrencyCode | null>(null);
  const [draftTipPresets, setDraftTipPresets] = useState<string | null>(null);
  const [draftPickupEnabled, setDraftPickupEnabled] = useState<boolean | null>(null);
  const [draftDeliveryEnabled, setDraftDeliveryEnabled] = useState<boolean | null>(null);
  const [draftDeliveryFee, setDraftDeliveryFee] = useState<string | null>(null);
  const [draftBilingualEnabled, setDraftBilingualEnabled] = useState<boolean | null>(null);
  const [draftAutoDeduct, setDraftAutoDeduct] = useState<boolean | null>(null);
  const [draftReservationsEnabled, setDraftReservationsEnabled] = useState<boolean | null>(null);
  const [copiedLoginLink, setCopiedLoginLink] = useState(false);
  const [qrPreview, setQrPreview] = useState<string | null>(null);

  const activeWarning = draftWarning ?? saved?.kitchenWarningMinutes ?? 15;
  const activeCritical = draftCritical ?? saved?.kitchenCriticalMinutes ?? 25;
  const activeKitchenSound = draftKitchenSound ?? saved?.kitchenSoundEnabled ?? true;
  const activeWaiterSound = draftWaiterSound ?? saved?.waiterSoundEnabled ?? true;
  const activeReviewsUrl = draftReviewsUrl !== null ? draftReviewsUrl : (saved?.googleReviewsUrl ?? "");
  const activeCurrency = (draftCurrency ?? saved?.currencyCode ?? "MXN") as CurrencyCode;
  const activeTipPresets = draftTipPresets !== null ? draftTipPresets : (saved?.tipPresets ?? "10,15,20");
  const activePickupEnabled = draftPickupEnabled ?? saved?.pickupEnabled ?? true;
  const activeDeliveryEnabled = draftDeliveryEnabled ?? saved?.deliveryEnabled ?? false;
  const activeDeliveryFee =
    draftDeliveryFee !== null ? draftDeliveryFee : String(saved?.deliveryFee ?? 0);
  const activeBilingualEnabled = draftBilingualEnabled ?? saved?.bilingualMenuEnabled ?? false;
  const activeAutoDeduct = draftAutoDeduct ?? saved?.autoDeductInventory ?? true;
  const activeReservationsEnabled = draftReservationsEnabled ?? saved?.reservationsEnabled ?? true;

  const parsedTips = useMemo(() => parseTipPresets(activeTipPresets), [activeTipPresets]);
  const invalidThresholds = activeCritical <= activeWarning;

  const hasChanges =
    saved !== undefined &&
    (activeWarning !== (saved.kitchenWarningMinutes ?? 15) ||
      activeCritical !== (saved.kitchenCriticalMinutes ?? 25) ||
      activeKitchenSound !== (saved.kitchenSoundEnabled ?? true) ||
      activeWaiterSound !== (saved.waiterSoundEnabled ?? true) ||
      activeReviewsUrl.trim() !== (saved.googleReviewsUrl ?? "").trim() ||
      activeCurrency !== (saved.currencyCode ?? "MXN") ||
      activeTipPresets.trim() !== (saved.tipPresets ?? "10,15,20").trim() ||
      activePickupEnabled !== (saved.pickupEnabled ?? true) ||
      activeDeliveryEnabled !== (saved.deliveryEnabled ?? false) ||
      Number(activeDeliveryFee || 0) !== Number(saved.deliveryFee ?? 0) ||
      activeBilingualEnabled !== (saved.bilingualMenuEnabled ?? false) ||
      activeAutoDeduct !== (saved.autoDeductInventory ?? true) ||
      activeReservationsEnabled !== (saved.reservationsEnabled ?? true));

  const privateLoginPath = saved?.slug ? `/login?r=${saved.slug}` : "/login";

  useEffect(() => {
    const trimmed = activeReviewsUrl.trim();
    if (!trimmed) {
      setQrPreview(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(trimmed, {
      width: 120,
      margin: 1,
      color: { dark: "#111111", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setQrPreview(url);
      })
      .catch(() => {
        if (active) setQrPreview(null);
      });
    return () => {
      active = false;
    };
  }, [activeReviewsUrl]);

  const saveMutation = useMutation({
    mutationFn: (payload: UpdateRestaurantSettingsRequest) =>
      api.patch<RestaurantSettingsResponse>(endpoints.settings.update(), payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.settings.detail(), updated);
      setDraftWarning(null);
      setDraftCritical(null);
      setDraftKitchenSound(null);
      setDraftWaiterSound(null);
      setDraftReviewsUrl(null);
      setDraftCurrency(null);
      setDraftTipPresets(null);
      setDraftPickupEnabled(null);
      setDraftDeliveryEnabled(null);
      setDraftDeliveryFee(null);
      setDraftBilingualEnabled(null);
      setDraftAutoDeduct(null);
      setDraftReservationsEnabled(null);
      queryClient.invalidateQueries({ queryKey: queryKeys.session.me() });
      toast.success("Reglas operativas, reseñas y cobro guardados.");
    },
  });

  function handleSave() {
    if (invalidThresholds) {
      toast.error("El umbral rojo (crítico) debe ser mayor al umbral amarillo.");
      return;
    }
    saveMutation.mutate({
      kitchenWarningMinutes: activeWarning,
      kitchenCriticalMinutes: activeCritical,
      kitchenSoundEnabled: activeKitchenSound,
      waiterSoundEnabled: activeWaiterSound,
      googleReviewsUrl: activeReviewsUrl.trim(),
      currencyCode: activeCurrency,
      tipPresets: activeTipPresets.trim(),
      pickupEnabled: activePickupEnabled,
      deliveryEnabled: activeDeliveryEnabled,
      deliveryFee: Math.max(0, Number(activeDeliveryFee || 0)),
      bilingualMenuEnabled: activeBilingualEnabled,
      autoDeductInventory: activeAutoDeduct,
      reservationsEnabled: activeReservationsEnabled,
    });
  }

  async function handleCopyLoginLink() {
    if (typeof window === "undefined") return;
    const fullUrl = `${window.location.origin}${privateLoginPath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLoginLink(true);
      toast.success("Enlace de acceso privado copiado.");
      window.setTimeout(() => setCopiedLoginLink(false), 2000);
    } catch {
      toast.error("No se pudo copiar el enlace.");
    }
  }

  const apiError = saveMutation.error instanceof ApiError ? saveMutation.error : null;

  if (!saved) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClockIcon className="size-5 text-brand" />
          Reglas Operativas, Reseñas, Moneda y Propinas
        </CardTitle>
        <CardDescription>
          Personaliza el portal de acceso de tu equipo, los tiempos y sonidos del KDS, el QR de
          reseñas en Google y la moneda/propinas en Caja y Menú QR.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        {apiError && (
          <Alert variant="destructive">
            <AlertTitle>No se pudieron guardar las reglas operativas</AlertTitle>
            <AlertDescription>{apiError.message}</AlertDescription>
          </Alert>
        )}

        {/* 1. ACCESO WHITE-LABEL DEL EQUIPO */}
        <div className="rounded-2xl border border-brand/25 bg-brand/5 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-bold flex items-center gap-1.5 text-foreground">
              <ShieldCheckIcon className="size-4 text-brand" />
              Login privado con tu marca (White-Label)
            </p>
            <p className="text-xs text-muted-foreground">
              Comparte este enlace con meseros, cocina y caja para que entren a un portal con tu
              logo, portada y color de marca sin teclear el slug.
            </p>
            <p className="font-mono text-xs font-semibold text-brand">{privateLoginPath}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button type="button" variant="outline" size="sm" onClick={handleCopyLoginLink}>
              {copiedLoginLink ? (
                <CheckIcon className="size-3.5 mr-1.5 text-emerald-500" />
              ) : (
                <CopyIcon className="size-3.5 mr-1.5" />
              )}
              {copiedLoginLink ? "Copiado" : "Copiar enlace"}
            </Button>
            <Button type="button" variant="brand" size="sm" asChild>
              <a href={privateLoginPath} target="_blank" rel="noreferrer">
                <ExternalLinkIcon className="size-3.5 mr-1.5" />
                Probar login
              </a>
            </Button>
          </div>
        </div>

        {/* 2. TIEMPOS DE ALERTA KDS + ALERTAS SONORAS */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-border/80 bg-card/70 p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <ClockIcon className="size-4 text-amber-500" />
                Umbrales de alerta en Cocina (KDS)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Define a los cuántos minutos una comanda pasa a alerta amarilla y roja crítica.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {KDS_THRESHOLD_PRESETS.map((preset) => {
                const isSelected =
                  activeWarning === preset.warning && activeCritical === preset.critical;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setDraftWarning(preset.warning);
                      setDraftCritical(preset.critical);
                    }}
                    className={cn(
                      "rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all",
                      isSelected
                        ? "border-brand bg-brand/15 text-brand"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {preset.label} ({preset.warning}m / {preset.critical}m)
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="kitchen-warning-min" className="text-xs">
                  Alerta amarilla (min)
                </Label>
                <Input
                  id="kitchen-warning-min"
                  type="number"
                  min={1}
                  max={120}
                  value={activeWarning}
                  onChange={(e) => setDraftWarning(Math.max(1, Number(e.target.value) || 1))}
                  className="font-mono font-bold"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kitchen-critical-min" className="text-xs">
                  Alerta roja crítica (min)
                </Label>
                <Input
                  id="kitchen-critical-min"
                  type="number"
                  min={2}
                  max={240}
                  value={activeCritical}
                  onChange={(e) => setDraftCritical(Math.max(2, Number(e.target.value) || 2))}
                  className="font-mono font-bold"
                />
              </div>
            </div>

            {invalidThresholds && (
              <p className="text-xs font-semibold text-destructive">
                El tiempo de alerta roja debe ser mayor que el de alerta amarilla.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-border/80 bg-card/70 p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <Volume2Icon className="size-4 text-brand" />
                Alertas sonoras en tiempo real
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Activa o silencia las notificaciones auditivas en pantallas de Cocina y Meseros.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 p-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground">Nueva comanda en Cocina (KDS)</p>
                  <p className="text-[11px] text-muted-foreground">
                    Emite campana de dos tonos al recibir un pedido nuevo.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => playKitchenOrderChime()}
                    className="h-8 text-xs"
                  >
                    Probar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeKitchenSound ? "brand" : "outline"}
                    onClick={() => setDraftKitchenSound(!activeKitchenSound)}
                    className="h-8 gap-1 text-xs"
                  >
                    {activeKitchenSound ? (
                      <>
                        <Volume2Icon className="size-3.5" /> Activo
                      </>
                    ) : (
                      <>
                        <VolumeXIcon className="size-3.5" /> Silencio
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 p-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground">Llamada de mesa a Meseros</p>
                  <p className="text-[11px] text-muted-foreground">
                    Emite timbre cuando un comensal pulsa &ldquo;Mesero&rdquo; en el Menú QR.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => playWaiterCallChime()}
                    className="h-8 text-xs"
                  >
                    Probar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeWaiterSound ? "brand" : "outline"}
                    onClick={() => setDraftWaiterSound(!activeWaiterSound)}
                    className="h-8 gap-1 text-xs"
                  >
                    {activeWaiterSound ? (
                      <>
                        <BellRingIcon className="size-3.5" /> Activo
                      </>
                    ) : (
                      <>
                        <VolumeXIcon className="size-3.5" /> Silencio
                      </>
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. MONEDA Y PROPINAS SUGERIDAS + QR DE RESEÑAS EN GOOGLE */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-border/80 bg-card/70 p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <CoinsIcon className="size-4 text-emerald-500" />
                Moneda y Propinas Sugeridas
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Se reflejan automáticamente en Caja, Tickets y Menú QR de comensales.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Moneda del negocio</Label>
              <div className="grid grid-cols-2 gap-2">
                {SUPPORTED_CURRENCIES.map((curr) => {
                  const selected = activeCurrency === curr.code;
                  return (
                    <button
                      key={curr.code}
                      type="button"
                      onClick={() => setDraftCurrency(curr.code)}
                      className={cn(
                        "flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all",
                        selected
                          ? "border-brand bg-brand/15 text-brand"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className="font-mono font-bold">{curr.code}</span>
                      <span className="truncate pl-2 text-[11px] opacity-80">{curr.symbol}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Ejemplo de precio:{" "}
                <strong className="font-mono text-foreground">
                  {formatCurrency(245, activeCurrency)} {activeCurrency}
                </strong>
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tip-presets" className="text-xs flex items-center gap-1">
                <PercentIcon className="size-3.5 text-brand" />
                Porcentajes de propina sugerida (separados por coma)
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {TIP_PRESET_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setDraftTipPresets(tpl.value)}
                    className={cn(
                      "rounded-lg border px-2 py-1 text-[11px] font-semibold transition-all",
                      activeTipPresets.trim() === tpl.value
                        ? "border-brand bg-brand/15 text-brand"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
              <Input
                id="tip-presets"
                value={activeTipPresets}
                onChange={(e) => setDraftTipPresets(e.target.value)}
                placeholder="10,15,20"
                className="font-mono"
              />
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span className="text-[11px] text-muted-foreground">Vista previa:</span>
                {[0, ...parsedTips].map((pct) => (
                  <span
                    key={pct}
                    className="rounded-md border border-brand/30 bg-brand/10 px-2 py-0.5 font-mono text-[11px] font-bold text-brand"
                  >
                    {pct}%
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border/80 bg-card/70 p-4 space-y-4">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <StarIcon className="size-4 text-amber-500 fill-amber-500" />
                QR de Reseñas en Google Maps
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Pega tu enlace de reseñas: se imprime como QR en el ticket térmico 80mm y aparece
                en el Menú QR cuando el cliente pide la cuenta.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="google-reviews-url" className="text-xs">
                Enlace de Reseñas de Google
              </Label>
              <Input
                id="google-reviews-url"
                type="url"
                value={activeReviewsUrl}
                onChange={(e) => setDraftReviewsUrl(e.target.value)}
                placeholder="https://g.page/r/tu-restaurante/review"
              />
            </div>

            {qrPreview ? (
              <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/70 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrPreview}
                  alt="Vista previa QR de Reseñas en Google"
                  className="size-20 rounded-lg border bg-white p-1 shrink-0"
                />
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-foreground">¡Califícanos en Google!</p>
                  <p className="text-[11px] text-muted-foreground">
                    Listo para imprimirse al pie de cada ticket térmico 80mm y mostrarse en el
                    cierre de cuenta del Menú QR.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-border/80 p-3 text-xs text-muted-foreground">
                Sin enlace configurado aún. Agrega el link de reseñas de tu perfil de Google Business
                para activar el QR automáticamente.
              </div>
            )}
          </div>
        </div>

        {/* 4. PEDIDOS PARA LLEVAR / DOMICILIO DESDE MICRO-SITIO + MENÚ BILINGÜE ES/EN */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-border/80 bg-card/70 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <ShoppingBagIcon className="size-4 text-brand" />
                Pedidos en línea desde tu Micro-sitio (0% comisiones)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Permite a clientes fuera del local ordenar para recoger o a domicilio directamente desde{" "}
                <span className="font-mono">/m/{saved.slug}</span>.
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-background/60 p-3">
                <div>
                  <p className="text-xs font-bold">Para llevar (Pick-up)</p>
                  <p className="text-[11px] text-muted-foreground">El cliente ordena y pasa a recoger al mostrador.</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={activePickupEnabled ? "brand" : "outline"}
                  onClick={() => setDraftPickupEnabled(!activePickupEnabled)}
                  className="h-8 text-xs shrink-0"
                >
                  {activePickupEnabled ? "Activo" : "Inactivo"}
                </Button>
              </div>
              <div className="flex flex-col gap-2.5 rounded-xl border border-border/70 bg-background/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold flex items-center gap-1">
                      <TruckIcon className="size-3.5 text-brand" /> Envío a domicilio
                    </p>
                    <p className="text-[11px] text-muted-foreground">Solicita dirección de entrega y suma costo de envío.</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeDeliveryEnabled ? "brand" : "outline"}
                    onClick={() => setDraftDeliveryEnabled(!activeDeliveryEnabled)}
                    className="h-8 text-xs shrink-0"
                  >
                    {activeDeliveryEnabled ? "Activo" : "Inactivo"}
                  </Button>
                </div>
                {activeDeliveryEnabled && (
                  <div className="flex items-center gap-2 pt-1 border-t border-border/50">
                    <Label htmlFor="delivery-fee" className="text-[11px] text-muted-foreground shrink-0">
                      Costo de envío ({activeCurrency}):
                    </Label>
                    <Input
                      id="delivery-fee"
                      type="number"
                      min={0}
                      step="0.50"
                      value={activeDeliveryFee}
                      onChange={(e) => setDraftDeliveryFee(e.target.value)}
                      className="h-8 w-28 font-mono text-xs font-bold"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border/80 bg-card/70 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <GlobeIcon className="size-4 text-sky-500" />
                Menú Bilingüe Automático (ES / EN)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Activa el selector de idioma Español / Inglés en la cabecera del Menú QR y del Micro-sitio
                para atender comensales internacionales.
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 p-3">
              <div>
                <p className="text-xs font-bold">Selector ES / EN visible para clientes</p>
                <p className="text-[11px] text-muted-foreground">
                  Traduce toda la interfaz y muestra el nombre/descripción en inglés que captures en tus
                  categorías, platillos y modificadores.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={activeBilingualEnabled ? "brand" : "outline"}
                onClick={() => setDraftBilingualEnabled(!activeBilingualEnabled)}
                className="h-8 text-xs shrink-0"
              >
                {activeBilingualEnabled ? "Activo (ES/EN)" : "Solo español"}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 p-3">
              <div>
                <p className="text-xs font-bold">Descuento automático de inventario por receta</p>
                <p className="text-[11px] text-muted-foreground">
                  Al cobrar una cuenta, descuenta del almacén los insumos configurados en la receta de cada platillo.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={activeAutoDeduct ? "brand" : "outline"}
                onClick={() => setDraftAutoDeduct(!activeAutoDeduct)}
                className="h-8 text-xs shrink-0"
              >
                {activeAutoDeduct ? "Automático" : "Manual"}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/60 p-3">
              <div>
                <p className="text-xs font-bold">Reservaciones en línea y Lista de Espera</p>
                <p className="text-[11px] text-muted-foreground">
                  Permite a los clientes reservar mesa o anotarse en lista de espera desde /m/{saved.slug}.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={activeReservationsEnabled ? "brand" : "outline"}
                onClick={() => setDraftReservationsEnabled(!activeReservationsEnabled)}
                className="h-8 text-xs shrink-0"
              >
                {activeReservationsEnabled ? "Activo" : "Inactivo"}
              </Button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
          <Button
            type="button"
            variant="brand"
            onClick={handleSave}
            disabled={!hasChanges || invalidThresholds || saveMutation.isPending}
          >
            {saveMutation.isPending ? "Guardando…" : "Guardar reglas operativas"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
