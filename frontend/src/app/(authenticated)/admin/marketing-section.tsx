"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2Icon,
  GiftIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  PlusIcon,
  SparklesIcon,
  TagIcon,
  Trash2Icon,
  TrophyIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/shared/money";
import { QueryState } from "@/components/shared/query-state";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import type {
  CouponDiscountType,
  CreateCouponRequest,
  LoyaltyConfigResponse,
  LoyaltyMember,
  TenantCoupon,
  UpdateLoyaltyConfigRequest,
} from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Panel de Retención y Marketing (Bloque 3):
 * - #8 Cupones de descuento y promociones programadas
 * - #9 Programa de Lealtad / Tarjeta de Sellos Digital (sin app)
 */
export function MarketingSection() {
  const queryClient = useQueryClient();

  // --- Estado formulario de nuevo cupón ---
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<CouponDiscountType>("PERCENT");
  const [discountValue, setDiscountValue] = useState("15");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [maxUses, setMaxUses] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");

  // --- Estado configuración de lealtad ---
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true);
  const [stampsTarget, setStampsTarget] = useState("6");
  const [rewardTitle, setRewardTitle] = useState("Postre o bebida de cortesía");
  const [minSpend, setMinSpend] = useState("0");

  // --- Estado acreditación manual rápida ---
  const [quickPhone, setQuickPhone] = useState("");
  const [quickName, setQuickName] = useState("");

  const couponsQuery = useQuery({
    queryKey: queryKeys.marketing.coupons(),
    queryFn: () => api.get<TenantCoupon[]>(endpoints.marketing.coupons()),
  });

  const loyaltyConfigQuery = useQuery({
    queryKey: queryKeys.marketing.loyaltyConfig(),
    queryFn: () => api.get<LoyaltyConfigResponse>(endpoints.marketing.loyaltyConfig()),
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.marketing.loyaltyMembers(),
    queryFn: () => api.get<LoyaltyMember[]>(endpoints.marketing.loyaltyMembers()),
  });

  useEffect(() => {
    if (loyaltyConfigQuery.data) {
      setLoyaltyEnabled(loyaltyConfigQuery.data.enabled);
      setStampsTarget(String(loyaltyConfigQuery.data.stampsTarget));
      setRewardTitle(loyaltyConfigQuery.data.rewardTitle);
      setMinSpend(String(loyaltyConfigQuery.data.minSpend ?? 0));
    }
  }, [loyaltyConfigQuery.data]);

  const createCouponMutation = useMutation({
    mutationFn: (payload: CreateCouponRequest) =>
      api.post<TenantCoupon>(endpoints.marketing.createCoupon(), payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.marketing.coupons() });
      setCode("");
      setDescription("");
      setDiscountValue("15");
      setMinOrderAmount("0");
      setMaxUses("");
      setValidFrom("");
      setValidUntil("");
      toast.success(`Cupón ${created.code} creado.`);
    },
    onError: (err) =>
      toast.error(err instanceof ApiError ? err.message : "No se pudo crear el cupón."),
  });

  const toggleCouponMutation = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      api.patch<TenantCoupon>(endpoints.marketing.toggleCoupon(id), { active }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.marketing.coupons() });
      toast.success(
        updated.active ? `Cupón ${updated.code} activado.` : `Cupón ${updated.code} pausado.`,
      );
    },
    onError: (err) =>
      toast.error(err instanceof ApiError ? err.message : "No se pudo actualizar el cupón."),
  });

  const deleteCouponMutation = useMutation({
    mutationFn: (id: string) => api.del<void>(endpoints.marketing.deleteCoupon(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.marketing.coupons() });
      toast.success("Cupón eliminado.");
    },
    onError: (err) =>
      toast.error(err instanceof ApiError ? err.message : "No se pudo eliminar el cupón."),
  });

  const saveLoyaltyMutation = useMutation({
    mutationFn: (payload: UpdateLoyaltyConfigRequest) =>
      api.patch<LoyaltyConfigResponse>(endpoints.marketing.updateLoyaltyConfig(), payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.marketing.loyaltyConfig() });
      toast.success("Programa de lealtad actualizado.");
    },
    onError: (err) =>
      toast.error(err instanceof ApiError ? err.message : "No se pudo guardar la configuración."),
  });

  const earnStampMutation = useMutation({
    mutationFn: (payload: { customerPhone: string; customerName?: string; amountSpent: number }) =>
      api.post<LoyaltyMember>(endpoints.marketing.earnStamp(), payload),
    onSuccess: (member) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.marketing.loyaltyMembers() });
      setQuickPhone("");
      setQuickName("");
      if (member) {
        toast.success(`+1 sello acreditado a ${member.customerName}.`);
      } else {
        toast.info("No se acreditó sello (verifica que el programa esté activo).");
      }
    },
    onError: (err) =>
      toast.error(err instanceof ApiError ? err.message : "No se pudo acreditar el sello."),
  });

  const redeemMutation = useMutation({
    mutationFn: (customerPhone: string) =>
      api.post<LoyaltyMember>(endpoints.marketing.redeemReward(), { customerPhone }),
    onSuccess: (member) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.marketing.loyaltyMembers() });
      toast.success(`Premio canjeado para ${member.customerName}.`);
    },
    onError: (err) =>
      toast.error(err instanceof ApiError ? err.message : "No se pudo canjear el premio."),
  });

  function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    const numericVal = Number(discountValue);
    if (!code.trim() || !Number.isFinite(numericVal) || numericVal <= 0) {
      toast.error("Ingresa un código y un valor de descuento válido.");
      return;
    }
    const minVal = Number(minOrderAmount);
    const maxVal = maxUses.trim() ? Number(maxUses) : null;

    createCouponMutation.mutate({
      code: code.trim().toUpperCase(),
      description: description.trim() || null,
      discountType,
      discountValue: numericVal,
      minOrderAmount: Number.isFinite(minVal) && minVal > 0 ? minVal : 0,
      maxUses: maxVal && Number.isInteger(maxVal) && maxVal > 0 ? maxVal : null,
      validFrom: validFrom || null,
      validUntil: validUntil || null,
    });
  }

  function handleSaveLoyalty(e: React.FormEvent) {
    e.preventDefault();
    const target = Number(stampsTarget);
    const spend = Number(minSpend);
    if (!Number.isInteger(target) || target < 2 || target > 30) {
      toast.error("La meta de sellos debe estar entre 2 y 30.");
      return;
    }
    saveLoyaltyMutation.mutate({
      enabled: loyaltyEnabled,
      stampsTarget: target,
      rewardTitle: rewardTitle.trim() || "Postre o bebida de cortesía",
      minSpend: Number.isFinite(spend) && spend >= 0 ? spend : 0,
    });
  }

  const coupons = couponsQuery.data ?? [];
  const activeCouponsCount = coupons.filter((c) => c.active).length;
  const members = membersQuery.data ?? [];
  const totalRewardsReady = members.reduce((sum, m) => sum + m.rewardsAvailable, 0);
  const currentTarget = loyaltyConfigQuery.data?.stampsTarget ?? 6;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* ================================================================= */}
      {/* #8 CUPONES DE DESCUENTO Y PROMOCIONES PROGRAMADAS                 */}
      {/* ================================================================= */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="border-b border-border/60 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <TagIcon className="size-4 text-brand" />
                Cupones y promociones programadas
              </CardTitle>
              <CardDescription>
                Crea códigos de porcentaje o monto fijo válidos en Caja, Menú QR y pedidos Para Llevar.
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              {activeCouponsCount} activos · {coupons.length} total
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 pt-5">
          {/* Formulario de creación */}
          <form
            onSubmit={handleCreateCoupon}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-border/70 bg-muted/20 p-4 sm:grid-cols-2"
          >
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Código del cupón *
              <Input
                placeholder="Ej. BIENVENIDO15"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                maxLength={40}
                className="font-mono uppercase"
                required
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Descripción corta
              <Input
                placeholder="Ej. 15% en tu primer pedido"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={160}
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Tipo de descuento
              <select
                aria-label="Tipo de descuento"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground"
              >
                <option value="PERCENT">Porcentaje (%)</option>
                <option value="FIXED">Monto fijo ($)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              {discountType === "PERCENT" ? "Porcentaje (%)" : "Descuento ($)"}
              <Input
                type="number"
                min="0.01"
                max={discountType === "PERCENT" ? "100" : "99999"}
                step="0.01"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="font-mono"
                required
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Consumo mínimo ($)
              <Input
                type="number"
                min="0"
                step="0.01"
                value={minOrderAmount}
                onChange={(e) => setMinOrderAmount(e.target.value)}
                className="font-mono"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Límite de usos (opcional)
              <Input
                type="number"
                min="1"
                placeholder="Ilimitado"
                value={maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                className="font-mono"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Vigente desde (opcional)
              <Input type="date" value={validFrom} onChange={(e) => setValidFrom(e.target.value)} />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Vigente hasta (opcional)
              <Input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
              />
            </label>

            <div className="sm:col-span-2 flex justify-end pt-1">
              <Button
                type="submit"
                variant="brand"
                disabled={createCouponMutation.isPending}
                className="gap-1.5 font-semibold"
              >
                <PlusIcon className="size-4" />
                {createCouponMutation.isPending ? "Creando…" : "Crear cupón"}
              </Button>
            </div>
          </form>

          {/* Listado de cupones */}
          <QueryState
            isLoading={couponsQuery.isLoading}
            error={couponsQuery.error}
            isEmpty={coupons.length === 0}
            emptyMessage="Todavía no has creado cupones. Crea tu primera promoción arriba."
          >
            <div className="flex flex-col gap-2.5">
              {coupons.map((coupon) => (
                <div
                  key={coupon.id}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                    coupon.active
                      ? "border-border/80 bg-card"
                      : "border-border/50 bg-muted/30 opacity-75",
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-brand/15 px-2 py-0.5 font-mono text-xs font-bold text-brand">
                        {coupon.code}
                      </span>
                      <Badge
                        variant={coupon.active ? "default" : "secondary"}
                        className="text-[10px]"
                      >
                        {coupon.discountType === "PERCENT"
                          ? `${coupon.discountValue}% OFF`
                          : `$${coupon.discountValue} OFF`}
                      </Badge>
                      {!coupon.active && (
                        <Badge variant="outline" className="text-[10px] text-muted-foreground">
                          Pausado
                        </Badge>
                      )}
                    </div>
                    {coupon.description && (
                      <p className="text-xs text-foreground/90">{coupon.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span>
                        Usos:{" "}
                        <strong className="font-mono text-foreground">
                          {coupon.usedCount}
                          {coupon.maxUses ? `/${coupon.maxUses}` : ""}
                        </strong>
                      </span>
                      {coupon.minOrderAmount > 0 && (
                        <span>
                          Mínimo: <Money amount={coupon.minOrderAmount} className="font-mono" />
                        </span>
                      )}
                      {(coupon.validFrom || coupon.validUntil) && (
                        <span>
                          Vigencia: {coupon.validFrom ?? "Hoy"} → {coupon.validUntil ?? "Sin fin"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={toggleCouponMutation.isPending}
                      onClick={() =>
                        toggleCouponMutation.mutate({ id: coupon.id, active: !coupon.active })
                      }
                      className="h-8 gap-1 text-xs"
                    >
                      {coupon.active ? (
                        <>
                          <PauseCircleIcon className="size-3.5" /> Pausar
                        </>
                      ) : (
                        <>
                          <PlayCircleIcon className="size-3.5 text-emerald-500" /> Activar
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`Eliminar cupón ${coupon.code}`}
                      disabled={deleteCouponMutation.isPending}
                      onClick={() => deleteCouponMutation.mutate(coupon.id)}
                      className="h-8 w-8 p-0 text-muted-foreground hover:border-destructive/40 hover:text-destructive"
                    >
                      <Trash2Icon className="size-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </QueryState>
        </CardContent>
      </Card>

      {/* ================================================================= */}
      {/* #9 PROGRAMA DE LEALTAD / TARJETA DE SELLOS DIGITAL (SIN APP)      */}
      {/* ================================================================= */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="border-b border-border/60 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <GiftIcon className="size-4 text-brand" />
                Tarjeta de Sellos Digital (Lealtad)
              </CardTitle>
              <CardDescription>
                Premia a tus clientes frecuentes con su teléfono o WhatsApp, sin instalar ninguna app.
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              {members.length} socios · {totalRewardsReady} premios listos
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 pt-5">
          {/* Configuración del programa */}
          <form
            onSubmit={handleSaveLoyalty}
            className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-muted/20 p-4"
          >
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-sm font-semibold">Programa de lealtad activo</p>
                <p className="text-xs text-muted-foreground">
                  Muestra la tarjeta de sellos en el Micro-sitio, Menú QR y acumula sellos en Caja.
                </p>
              </div>
              <input
                type="checkbox"
                checked={loyaltyEnabled}
                onChange={(e) => setLoyaltyEnabled(e.target.checked)}
                className="size-4 accent-brand"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
                Sellos por premio
                <Input
                  type="number"
                  min="2"
                  max="30"
                  value={stampsTarget}
                  onChange={(e) => setStampsTarget(e.target.value)}
                  className="font-mono"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground sm:col-span-2">
                Premio al completar tarjeta
                <Input
                  value={rewardTitle}
                  onChange={(e) => setRewardTitle(e.target.value)}
                  maxLength={200}
                  placeholder="Ej. Postre o bebida de cortesía"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground sm:col-span-2">
                Consumo mínimo para ganar sello ($)
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={minSpend}
                  onChange={(e) => setMinSpend(e.target.value)}
                  className="font-mono"
                />
              </label>

              <div className="flex items-end">
                <Button
                  type="submit"
                  variant="brand"
                  disabled={saveLoyaltyMutation.isPending}
                  className="w-full font-semibold"
                >
                  {saveLoyaltyMutation.isPending ? "Guardando…" : "Guardar reglas"}
                </Button>
              </div>
            </div>
          </form>

          {/* Acreditación rápida manual */}
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-border/80 p-3">
            <label className="flex-1 min-w-[140px] flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Teléfono / WhatsApp
              <Input
                placeholder="5512345678"
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
                className="h-9 font-mono"
              />
            </label>
            <label className="flex-1 min-w-[140px] flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              Nombre (opcional)
              <Input
                placeholder="Ej. Sofía López"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                className="h-9"
              />
            </label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!quickPhone.trim() || earnStampMutation.isPending}
              onClick={() =>
                earnStampMutation.mutate({
                  customerPhone: quickPhone.trim(),
                  customerName: quickName.trim() || undefined,
                  amountSpent: Math.max(0, Number(minSpend) || 0),
                })
              }
              className="h-9 gap-1 font-semibold"
            >
              <SparklesIcon className="size-3.5 text-brand" />
              +1 sello manual
            </Button>
          </div>

          {/* Lista de socios frecuentes */}
          <QueryState
            isLoading={membersQuery.isLoading}
            error={membersQuery.error}
            isEmpty={members.length === 0}
            emptyMessage="Aún no hay clientes inscritos. Se registran desde el Menú QR, al pedir Para Llevar o desde Caja."
          >
            <div className="flex flex-col gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{member.customerName}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {member.customerPhone}
                      </span>
                      {member.rewardsAvailable > 0 && (
                        <Badge className="gap-1 bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/20 border-emerald-500/30 text-[10px]">
                          <TrophyIcon className="size-3" />
                          {member.rewardsAvailable}{" "}
                          {member.rewardsAvailable === 1 ? "premio listo" : "premios listos"}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                      <span className="font-mono font-semibold text-brand">
                        Sellos: {member.stamps}/{currentTarget}
                      </span>
                      <span>Visitas: {member.totalVisits}</span>
                      <span>
                        Consumo: <Money amount={member.totalSpent} className="font-mono" />
                      </span>
                      {member.rewardsRedeemed > 0 && (
                        <span className="inline-flex items-center gap-1 text-emerald-500">
                          <CheckCircle2Icon className="size-3" />
                          {member.rewardsRedeemed} canjeados
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={earnStampMutation.isPending}
                      onClick={() =>
                        earnStampMutation.mutate({
                          customerPhone: member.customerPhone,
                          customerName: member.customerName,
                          amountSpent: Math.max(0, Number(minSpend) || 0),
                        })
                      }
                      className="h-8 text-xs font-semibold"
                    >
                      +1 sello
                    </Button>
                    {member.rewardsAvailable > 0 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="brand"
                        disabled={redeemMutation.isPending}
                        onClick={() => redeemMutation.mutate(member.customerPhone)}
                        className="h-8 text-xs font-semibold"
                      >
                        Canjear premio
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </QueryState>
        </CardContent>
      </Card>
    </div>
  );
}
