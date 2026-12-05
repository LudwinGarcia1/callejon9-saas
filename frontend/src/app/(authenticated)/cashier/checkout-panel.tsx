"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BanknoteIcon,
  CheckCircle2Icon,
  CreditCardIcon,
  GiftIcon,
  LandmarkIcon,
  MinusIcon,
  PercentIcon,
  PlusIcon,
  QrCodeIcon,
  ReceiptIcon,
  ScissorsIcon,
  SearchIcon,
  SmartphoneIcon,
  TagIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MercadoPagoQrModal } from "@/components/shared/mercadopago-qr-modal";
import { Money } from "@/components/shared/money";
import { QueryState } from "@/components/shared/query-state";
import { TicketSummary } from "@/components/shared/ticket-summary";
import { useSession } from "@/hooks/use-session";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatRoundedCurrency, getCurrencyConfig, parseTipPresets } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { paymentBalance, splitEqually } from "@/lib/split-payments";
import {
  PAYMENT_METHOD_LABELS,
  type CheckoutRequest,
  type CouponValidationResponse,
  type LoyaltyCardResponse,
  type LoyaltyMember,
  type OrderResponse,
  type PaymentRequest,
  type SplitItemSelection,
  type SplitItemsCheckoutRequest,
  type TicketResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export function CheckoutPanel({ orderId }: { orderId: string }) {
  const { user } = useSession();
  const client = useQueryClient();
  const currencyConfig = getCurrencyConfig(user?.currencyCode);
  const tipPresets = [0, ...parseTipPresets(user?.tipPresets)];
  const cashBillPresets = currencyConfig.cashBills;
  const [tipPercent, setTipPercent] = useState(0);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [parts, setParts] = useState(2);
  const [ticket, setTicket] = useState<TicketResponse | null>(null);
  const [isMpModalOpen, setIsMpModalOpen] = useState(false);
  const [splitMode, setSplitMode] = useState<"FULL" | "BY_ITEM">("FULL");
  const [selectedQtyByItem, setSelectedQtyByItem] = useState<Record<string, number>>({});
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResponse | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [loyaltyPhone, setLoyaltyPhone] = useState("");
  const [loyaltyCard, setLoyaltyCard] = useState<LoyaltyCardResponse | null>(null);
  const submitting = useRef(false);

  const query = useQuery({
    queryKey: queryKeys.orders.detail(orderId),
    queryFn: () => api.get<OrderResponse>(endpoints.orders.detail(orderId)),
  });

  const selectedItems = useMemo<SplitItemSelection[]>(() => {
    if (splitMode !== "BY_ITEM" || !query.data) return [];
    const list: SplitItemSelection[] = [];
    for (const item of query.data.items) {
      const remaining = Math.max(0, item.quantity - (item.paidQuantity ?? 0));
      const picked = Math.min(remaining, selectedQtyByItem[item.id] ?? 0);
      if (picked > 0) {
        list.push({ orderItemId: item.id, quantity: picked });
      }
    }
    return list;
  }, [splitMode, query.data, selectedQtyByItem]);

  const remainingOrderSubtotal = useMemo(() => {
    if (!query.data) return 0;
    const hasPartialPaid = query.data.items.some((it) => (it.paidQuantity ?? 0) > 0);
    if (!hasPartialPaid) {
      const preDiscount = query.data.discountAmount ?? 0;
      return preDiscount > 0
        ? Math.round((query.data.total + preDiscount) * 100) / 100
        : query.data.total;
    }
    return (
      Math.round(
        query.data.items.reduce(
          (sum, it) => sum + it.unitPrice * Math.max(0, it.quantity - (it.paidQuantity ?? 0)),
          0,
        ) * 100,
      ) / 100
    );
  }, [query.data]);

  const subtotal = useMemo(() => {
    if (splitMode === "BY_ITEM" && query.data) {
      const sum = selectedItems.reduce((acc, sel) => {
        const item = query.data.items.find((it) => it.id === sel.orderItemId);
        return acc + (item ? item.unitPrice * sel.quantity : 0);
      }, 0);
      return Math.round(sum * 100) / 100;
    }
    return remainingOrderSubtotal;
  }, [splitMode, query.data, selectedItems, remainingOrderSubtotal]);

  const preAppliedOrderCoupon =
    splitMode === "FULL" &&
    query.data?.couponCode &&
    (query.data.discountAmount ?? 0) > 0
      ? { code: query.data.couponCode, discountAmount: query.data.discountAmount ?? 0 }
      : null;

  const effectiveDiscount = useMemo(() => {
    if (appliedCoupon?.valid) {
      return Math.min(subtotal, Math.round(appliedCoupon.discountAmount * 100) / 100);
    }
    if (preAppliedOrderCoupon) {
      return Math.min(subtotal, Math.round(preAppliedOrderCoupon.discountAmount * 100) / 100);
    }
    return 0;
  }, [appliedCoupon, preAppliedOrderCoupon, subtotal]);

  const effectiveCouponCode = appliedCoupon?.valid
    ? appliedCoupon.code
    : preAppliedOrderCoupon?.code ?? null;

  const netSubtotal = Math.max(0, Math.round((subtotal - effectiveDiscount) * 100) / 100);
  const tip = Math.round(netSubtotal * tipPercent) / 100;
  const total = Math.round((netSubtotal + tip) * 100) / 100;
  const balance = paymentBalance(payments, total);

  const validateCouponMutation = useMutation({
    mutationFn: (rawCode: string) =>
      api.post<CouponValidationResponse>(endpoints.marketing.validateCoupon(), {
        code: rawCode.trim(),
        subtotal,
      }),
    onSuccess: (res) => {
      if (res.valid) {
        setAppliedCoupon(res);
        setCouponError(null);
        setPayments([]);
        toast.success(res.message);
      } else {
        setAppliedCoupon(null);
        setCouponError(res.message);
      }
    },
    onError: (err) => {
      setAppliedCoupon(null);
      setCouponError(err instanceof ApiError ? err.message : "No se pudo validar el cupón.");
    },
  });

  const lookupLoyaltyMutation = useMutation({
    mutationFn: (phone: string) =>
      api.get<LoyaltyCardResponse>(endpoints.marketing.lookupLoyalty(phone.trim())),
    onSuccess: (res) => {
      setLoyaltyCard(res);
      if (!res.enabled) {
        toast.info("El programa de lealtad está desactivado.");
      }
    },
    onError: (err) => {
      setLoyaltyCard(null);
      toast.error(err instanceof ApiError ? err.message : "No se pudo consultar la tarjeta.");
    },
  });

  const redeemLoyaltyMutation = useMutation({
    mutationFn: (phone: string) =>
      api.post<LoyaltyMember>(endpoints.marketing.redeemReward(), { customerPhone: phone }),
    onSuccess: (member) => {
      setLoyaltyCard((prev) => (prev ? { ...prev, member } : prev));
      client.invalidateQueries({ queryKey: queryKeys.marketing.loyaltyMembers() });
      toast.success(`Premio canjeado para ${member.customerName}.`);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "No se pudo canjear el premio.");
    },
  });

  const mutation = useMutation({
    mutationFn: () => {
      const couponToSend = appliedCoupon?.valid ? appliedCoupon.code : undefined;
      const phoneToSend = loyaltyPhone.trim() || undefined;
      if (splitMode === "BY_ITEM") {
        return api.post<TicketResponse>(endpoints.orders.checkoutItems(orderId), {
          items: selectedItems,
          tipPercent,
          payments,
          ...(couponToSend ? { couponCode: couponToSend } : {}),
          ...(phoneToSend ? { loyaltyPhone: phoneToSend } : {}),
        } satisfies SplitItemsCheckoutRequest);
      }
      return api.post<TicketResponse>(endpoints.orders.checkout(orderId), {
        payments,
        tipPercent,
        ...(couponToSend ? { couponCode: couponToSend } : {}),
        ...(phoneToSend ? { loyaltyPhone: phoneToSend } : {}),
      } satisfies CheckoutRequest);
    },
    onSuccess: (result) => {
      setTicket(result);
      setSelectedQtyByItem({});
      setPayments([]);
      setAppliedCoupon(null);
      setCouponInput("");
      setCouponError(null);
      setLoyaltyPhone("");
      setLoyaltyCard(null);
      for (const key of [
        queryKeys.orders.all(),
        queryKeys.orders.detail(orderId),
        queryKeys.tables.all(),
        queryKeys.sales.all(),
        queryKeys.analytics.all(),
        queryKeys.marketing.coupons(),
        queryKeys.marketing.loyaltyMembers(),
      ]) {
        client.invalidateQueries({ queryKey: key });
      }
      toast.success(`Cobro registrado. Ticket ${result.folio}.`);
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : "No se pudo registrar el cobro."),
    onSettled: () => {
      submitting.current = false;
    },
  });

  function charge() {
    if (
      submitting.current ||
      !balance.valid ||
      (splitMode === "BY_ITEM" && selectedItems.length === 0) ||
      !Number.isFinite(tipPercent) ||
      tipPercent < 0 ||
      tipPercent > 100
    ) {
      return;
    }
    submitting.current = true;
    mutation.mutate();
  }

  function update(index: number, patch: Partial<PaymentRequest>) {
    setPayments((current) =>
      current.map((payment, i) => (i === index ? { ...payment, ...patch } : payment)),
    );
  }

  const closed = query.data?.status === "PAID" || query.data?.status === "CANCELED";

  return (
    <>
      {/* COLUMNA 2: DETALLE DE CONSUMO Y CONFIGURACION DE PAGOS */}
      <section className="flex flex-col gap-6 overflow-y-auto px-5 py-6 sm:px-7">
        <QueryState isLoading={query.isLoading} error={query.error} isEmpty={!query.data}>
          {query.data && (
            <>
              <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border/80 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-brand/15 px-2 py-0.5 font-mono text-[11px] font-bold text-brand">
                      {query.data.folio}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <UsersIcon className="size-3.5" />
                      {query.data.guestCount}{" "}
                      {query.data.guestCount === 1 ? "comensal" : "comensales"}
                    </span>
                  </div>
                  <h1 className="mt-1 font-display text-3xl font-bold leading-tight">
                    Cobrar cuenta
                  </h1>
                </div>
                <span className="rounded-full border border-border/80 bg-card px-3 py-1 font-mono text-xs text-muted-foreground">
                  {query.data.items.length}{" "}
                  {query.data.items.length === 1 ? "partida" : "partidas"}
                </span>
              </header>

              {/* Partidas consumidas (con soporte de División por Platillo y Modificadores) */}
              <div className="rounded-2xl border border-border/80 bg-card/70 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-muted/25 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <ReceiptIcon className="size-3.5 text-brand" />
                    Consumo de la orden
                  </span>
                  {!closed && !ticket && (
                    <div className="inline-flex rounded-lg border border-border/80 bg-background/80 p-0.5 normal-case tracking-normal">
                      <button
                        type="button"
                        onClick={() => {
                          setSplitMode("FULL");
                          setPayments([]);
                        }}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors",
                          splitMode === "FULL"
                            ? "bg-brand text-brand-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        Cuenta completa
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSplitMode("BY_ITEM");
                          setPayments([]);
                        }}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors",
                          splitMode === "BY_ITEM"
                            ? "bg-brand text-brand-foreground"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        Cobrar por platillo
                      </button>
                    </div>
                  )}
                </div>
                {query.data.items.length === 0 ? (
                  <p className="px-4 py-5 text-xs text-muted-foreground">Sin partidas listadas.</p>
                ) : (
                  <div className="divide-y divide-border/60">
                    {query.data.items.map((item) => {
                      const paidQty = item.paidQuantity ?? 0;
                      const remainingQty = Math.max(0, item.quantity - paidQty);
                      const pickedQty = Math.min(remainingQty, selectedQtyByItem[item.id] ?? 0);
                      const isFullyPaid = remainingQty === 0;

                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors",
                            isFullyPaid && "opacity-55",
                            splitMode === "BY_ITEM" && pickedQty > 0 && "bg-brand/[0.07]",
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-xs font-bold text-brand">
                                {item.quantity} ×
                              </span>
                              <span className={cn("font-medium text-foreground", isFullyPaid && "line-through")}>
                                {item.productName}
                              </span>
                              {isFullyPaid ? (
                                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                                  Pagado
                                </span>
                              ) : paidQty > 0 ? (
                                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                                  {paidQty} pagado · {remainingQty} pendiente
                                </span>
                              ) : null}
                            </div>
                            {item.modifiers && item.modifiers.length > 0 && (
                              <p className="mt-0.5 text-xs text-brand/90">
                                {item.modifiers
                                  .map((m) =>
                                    m.priceDelta > 0
                                      ? `${m.optionName} (+${formatRoundedCurrency(m.priceDelta, currencyConfig.code)})`
                                      : m.optionName,
                                  )
                                  .join(" · ")}
                              </p>
                            )}
                            {item.notes && (
                              <p className="mt-0.5 text-xs text-muted-foreground">{item.notes}</p>
                            )}
                          </div>

                          {splitMode === "BY_ITEM" && !closed && !ticket && !isFullyPaid ? (
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background p-0.5">
                                <button
                                  type="button"
                                  aria-label={`Quitar 1 ${item.productName}`}
                                  onClick={() =>
                                    setSelectedQtyByItem((prev) => ({
                                      ...prev,
                                      [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
                                    }))
                                  }
                                  className="flex size-6 items-center justify-center rounded-md hover:bg-muted text-muted-foreground"
                                >
                                  <MinusIcon className="size-3" />
                                </button>
                                <span className="min-w-[24px] text-center font-mono text-xs font-bold">
                                  {pickedQty}/{remainingQty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Seleccionar 1 ${item.productName}`}
                                  onClick={() =>
                                    setSelectedQtyByItem((prev) => ({
                                      ...prev,
                                      [item.id]: Math.min(remainingQty, (prev[item.id] ?? 0) + 1),
                                    }))
                                  }
                                  className="flex size-6 items-center justify-center rounded-md bg-brand text-brand-foreground"
                                >
                                  <PlusIcon className="size-3" />
                                </button>
                              </div>
                              <Money
                                amount={item.unitPrice * (pickedQty > 0 ? pickedQty : remainingQty)}
                                className="min-w-[70px] text-right font-mono text-sm font-semibold text-foreground"
                              />
                            </div>
                          ) : (
                            <Money
                              amount={item.unitPrice * item.quantity}
                              className="shrink-0 font-mono text-sm font-semibold text-foreground"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {closed && !ticket && (
                <p
                  role="status"
                  className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground"
                >
                  La orden está cerrada y no admite cobro.
                </p>
              )}

              {!closed && !ticket && (
                <fieldset
                  disabled={mutation.isPending}
                  className="flex flex-col gap-5 rounded-2xl border border-border/80 bg-card/70 p-4 sm:p-5"
                >
                  <legend className="eyebrow px-1 text-brand">Pagos de la cuenta</legend>

                  {/* Selector rapido de Propina */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                        <PercentIcon className="size-3.5 text-brand" />
                        Propina (%)
                        <Input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={tipPercent}
                          onChange={(e) => setTipPercent(Number(e.target.value))}
                          className="ml-2 h-8 w-20 font-mono text-xs font-bold"
                        />
                      </label>
                      <div className="flex gap-1.5">
                        {tipPresets.map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setTipPercent(pct)}
                            className={cn(
                              "rounded-lg border px-2.5 py-1 font-mono text-xs font-bold transition-all active:scale-95",
                              tipPercent === pct
                                ? "border-brand bg-brand text-brand-foreground shadow-xs"
                                : "border-border bg-background text-muted-foreground hover:border-brand/40 hover:text-foreground",
                            )}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Cupón de descuento y Lealtad del cliente */}
                  <div className="grid grid-cols-1 gap-3 border-t border-border/60 pt-3.5 sm:grid-cols-2">
                    {/* Cupón */}
                    <div className="flex flex-col gap-1.5 rounded-xl border border-border/70 bg-background/50 p-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                        <TagIcon className="size-3.5 text-brand" />
                        Cupón de descuento
                      </span>
                      {effectiveCouponCode ? (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs">
                          <span className="font-mono font-bold text-emerald-500">
                            {effectiveCouponCode} · -<Money amount={effectiveDiscount} className="font-mono" />
                          </span>
                          {appliedCoupon && (
                            <button
                              type="button"
                              aria-label="Quitar cupón"
                              onClick={() => {
                                setAppliedCoupon(null);
                                setCouponInput("");
                                setCouponError(null);
                                setPayments([]);
                              }}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              <XIcon className="size-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex gap-1.5">
                          <Input
                            aria-label="Código de cupón"
                            placeholder="Ej. BIENVENIDO15"
                            value={couponInput}
                            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                            className="h-8 font-mono text-xs uppercase"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!couponInput.trim() || subtotal <= 0 || validateCouponMutation.isPending}
                            onClick={() => validateCouponMutation.mutate(couponInput)}
                            className="h-8 px-2.5 text-xs font-semibold"
                          >
                            {validateCouponMutation.isPending ? "…" : "Aplicar"}
                          </Button>
                        </div>
                      )}
                      {couponError && (
                        <p className="text-[11px] font-medium text-destructive">{couponError}</p>
                      )}
                    </div>

                    {/* Lealtad del cliente */}
                    <div className="flex flex-col gap-1.5 rounded-xl border border-border/70 bg-background/50 p-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                        <GiftIcon className="size-3.5 text-brand" />
                        Lealtad del cliente (teléfono)
                      </span>
                      <div className="flex gap-1.5">
                        <Input
                          aria-label="Teléfono de lealtad"
                          placeholder="5512345678 (+1 sello al cobrar)"
                          value={loyaltyPhone}
                          onChange={(e) => {
                            setLoyaltyPhone(e.target.value);
                            if (!e.target.value.trim()) setLoyaltyCard(null);
                          }}
                          className="h-8 font-mono text-xs"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label="Buscar tarjeta de lealtad"
                          disabled={loyaltyPhone.trim().length < 7 || lookupLoyaltyMutation.isPending}
                          onClick={() => lookupLoyaltyMutation.mutate(loyaltyPhone)}
                          className="h-8 px-2 text-xs"
                        >
                          <SearchIcon className="size-3.5" />
                        </Button>
                      </div>
                      {loyaltyCard && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand/10 px-2.5 py-1.5 text-[11px]">
                          {loyaltyCard.member ? (
                            <>
                              <span className="font-medium text-foreground">
                                {loyaltyCard.member.customerName} ·{" "}
                                <strong className="font-mono text-brand">
                                  {loyaltyCard.member.stamps}/{loyaltyCard.stampsTarget} sellos
                                </strong>
                              </span>
                              {loyaltyCard.member.rewardsAvailable > 0 && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="brand"
                                  disabled={redeemLoyaltyMutation.isPending}
                                  onClick={() =>
                                    redeemLoyaltyMutation.mutate(loyaltyCard.member!.customerPhone)
                                  }
                                  className="h-6 px-2 text-[10px] font-bold"
                                >
                                  Canjear premio ({loyaltyCard.member.rewardsAvailable})
                                </Button>
                              )}
                            </>
                          ) : (
                            <span className="text-muted-foreground">
                              Cliente nuevo: recibirá su 1er sello al cobrar.
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Atajos de division o pago unico */}
                  <div className="flex flex-wrap items-end gap-2 border-y border-border/60 py-3.5">
                    <Button
                      type="button"
                      variant="brand"
                      size="sm"
                      onClick={() => setPayments([{ method: "CASH", amount: total }])}
                      className="h-9 font-semibold"
                    >
                      Pago único exacto
                    </Button>
                    <div className="flex items-end gap-2">
                      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        Personas
                        <Input
                          aria-label="Personas"
                          type="number"
                          min="1"
                          max="50"
                          value={parts}
                          onChange={(e) => setParts(Number(e.target.value))}
                          className="h-9 w-16 font-mono text-xs font-bold"
                        />
                      </label>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={
                          !Number.isInteger(parts) ||
                          parts < 1 ||
                          parts > 50 ||
                          parts > Math.round(total * 100)
                        }
                        onClick={() => setPayments(splitEqually(total, parts))}
                        className="h-9 gap-1.5 text-xs"
                      >
                        <ScissorsIcon className="size-3.5" />
                        Dividir en partes iguales
                      </Button>
                    </div>
                  </div>

                  {/* Lineas de pago */}
                  <div className="flex flex-col gap-3">
                    {payments.map((payment, index) => (
                      <div
                        key={index}
                        className="flex flex-col gap-2.5 rounded-xl border border-border/80 bg-background/60 p-3.5"
                      >
                        <div className="flex flex-wrap items-end gap-2.5">
                          <label className="flex-1 min-w-[140px] text-xs text-muted-foreground">
                            Método {index + 1}
                            <select
                              aria-label={`Método ${index + 1}`}
                              value={payment.method}
                              className="mt-1 h-10 w-full rounded-lg border border-input bg-background px-2.5 text-sm font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-brand"
                              onChange={(e) =>
                                update(index, {
                                  method: e.target.value as PaymentRequest["method"],
                                })
                              }
                            >
                              {(["CASH", "CARD", "TRANSFER", "MERCADOPAGO"] as const).map(
                                (method) => (
                                  <option key={method} value={method}>
                                    {PAYMENT_METHOD_LABELS[method]}
                                  </option>
                                ),
                              )}
                            </select>
                          </label>
                          <label className="flex-1 min-w-[130px] text-xs text-muted-foreground">
                            Monto recibido {index + 1}
                            <Input
                              aria-label={`Monto recibido ${index + 1}`}
                              type="number"
                              min="0.01"
                              max="99999999.99"
                              step="0.01"
                              value={payment.amount || ""}
                              onChange={(e) => update(index, { amount: Number(e.target.value) })}
                              className="mt-1 h-10 font-mono text-sm font-bold"
                            />
                          </label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`Quitar pago ${index + 1}`}
                            onClick={() => setPayments(payments.filter((_, i) => i !== index))}
                            className="h-10 gap-1 text-xs text-muted-foreground hover:border-destructive/50 hover:text-destructive"
                          >
                            <Trash2Icon className="size-3.5" />
                            Quitar
                          </Button>
                        </div>

                        {/* Billetes rapidos para pagos en efectivo */}
                        {payment.method === "CASH" && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                              <BanknoteIcon className="size-3.5 text-emerald-500" />
                              Billetes:
                            </span>
                            {cashBillPresets.map((bill) => (
                              <button
                                key={bill}
                                type="button"
                                onClick={() => update(index, { amount: bill })}
                                className="rounded-md border border-border/70 bg-muted/30 px-2 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground hover:border-brand/50 hover:text-foreground"
                              >
                                {formatRoundedCurrency(bill, currencyConfig.code)}
                              </button>
                            ))}
                          </div>
                        )}

                        {payment.method === "MERCADOPAGO" && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#009ee3]/40 bg-[#009ee3]/10 p-2.5 text-xs text-[#009ee3]">
                            <div className="flex items-center gap-1.5 font-medium">
                              <SmartphoneIcon className="size-4 shrink-0" />
                              <span>Pasarela digital oficial con QR dinámico o Checkout Pro.</span>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              className="h-7 bg-[#009ee3] text-xs font-semibold text-white hover:bg-[#0081ba]"
                              onClick={() => setIsMpModalOpen(true)}
                            >
                              Abrir Pasarela QR
                            </Button>
                          </div>
                        )}
                        {payment.method === "CARD" && (
                          <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <CreditCardIcon className="size-3.5 text-brand" />
                            Terminal bancaria física: cobra en terminal y confirma el monto exacto.
                          </p>
                        )}
                        {payment.method === "TRANSFER" && (
                          <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <LandmarkIcon className="size-3.5 text-indigo-400" />
                            Transferencia SPEI: verifica el comprobante antes de confirmar.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    disabled={payments.length >= 50}
                    onClick={() =>
                      setPayments([...payments, { method: "CASH", amount: balance.remaining }])
                    }
                    className="gap-1.5 border-dashed"
                  >
                    <PlusIcon className="size-4" />
                    Agregar pago por monto libre
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Los montos incluyen propina. Si cambias la propina, ajusta los pagos. Solo el
                    efectivo admite cambio.
                  </p>
                </fieldset>
              )}
            </>
          )}
        </QueryState>
      </section>

      {/* COLUMNA 3: RESUMEN DE COBRO Y ACCION FINAL */}
      <aside className="flex flex-col justify-between gap-5 bg-surface-alt px-5 py-6 xl:border-l">
        {ticket ? (
          <div className="flex flex-col gap-3">
            <TicketSummary ticket={ticket} />
            {query.data && query.data.status !== "PAID" && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setTicket(null);
                  query.refetch();
                }}
                className="w-full font-bold"
              >
                Seguir cobrando platillos pendientes
              </Button>
            )}
          </div>
        ) : (
          query.data && (
            <div className="flex flex-col gap-5">
              {/* Bloque Total Destacado */}
              <div className="rounded-2xl border border-brand/30 bg-gradient-to-br from-brand/15 via-card to-card p-5 shadow-sm">
                <p className="eyebrow text-brand">Total a cobrar</p>
                <Money
                  amount={total}
                  className="mt-1 block font-display text-5xl font-bold leading-none text-brand-strong"
                />
                <div className="mt-4 space-y-1.5 border-t border-border/70 pt-3 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <Money amount={subtotal} className="font-mono text-foreground" />
                  </div>
                  {effectiveDiscount > 0 && (
                    <div className="flex justify-between font-medium text-emerald-500">
                      <span>Cupón {effectiveCouponCode}</span>
                      <span className="font-mono">
                        -<Money amount={effectiveDiscount} className="font-mono" />
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted-foreground">
                    <span>Propina ({tipPercent}%)</span>
                    <Money amount={tip} className="font-mono text-foreground" />
                  </div>
                </div>
              </div>

              {/* Balance de cobertura y cambio */}
              <div className="space-y-2.5 rounded-2xl border border-border/80 bg-card/70 p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Falta cubrir</span>
                  <Money
                    amount={balance.remaining}
                    className={cn(
                      "font-mono text-base font-bold",
                      balance.remaining === 0 ? "text-emerald-400" : "text-foreground",
                    )}
                  />
                </div>
                <div className="flex items-center justify-between border-t border-border/60 pt-2.5">
                  <span className="text-muted-foreground">Cambio de efectivo</span>
                  <Money
                    amount={balance.change}
                    className={cn(
                      "font-mono text-base font-bold",
                      balance.change > 0 ? "text-emerald-400" : "text-muted-foreground",
                    )}
                  />
                </div>
                {balance.valid && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/12 px-2.5 py-1.5 text-xs font-semibold text-emerald-400">
                    <CheckCircle2Icon className="size-3.5 shrink-0" />
                    Cuenta cubierta y lista para confirmar
                  </div>
                )}
              </div>

              {balance.nonCashExcess && (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs font-semibold text-destructive"
                >
                  Los pagos sin efectivo exceden el total.
                </p>
              )}
              {mutation.error && (
                <p
                  role="alert"
                  className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs font-semibold text-destructive"
                >
                  {mutation.error.message}
                </p>
              )}

              {!closed && (
                <div className="flex flex-col gap-2.5 pt-1">
                  {payments.length === 1 && payments[0].method === "MERCADOPAGO" ? (
                    <Button
                      className="h-14 gap-2 bg-[#009ee3] text-lg font-bold text-white shadow-sm hover:bg-[#0081ba]"
                      disabled={
                        !balance.valid ||
                        !Number.isFinite(tipPercent) ||
                        tipPercent < 0 ||
                        tipPercent > 100 ||
                        mutation.isPending
                      }
                      onClick={() => setIsMpModalOpen(true)}
                    >
                      <QrCodeIcon className="size-5" />
                      Cobrar con QR Mercado Pago
                    </Button>
                  ) : (
                    <Button
                      variant="brand"
                      className="h-14 text-lg font-bold shadow-md"
                      disabled={
                        !balance.valid ||
                        (splitMode === "BY_ITEM" && selectedItems.length === 0) ||
                        !Number.isFinite(tipPercent) ||
                        tipPercent < 0 ||
                        tipPercent > 100 ||
                        mutation.isPending
                      }
                      onClick={charge}
                    >
                      {mutation.isPending
                        ? "Cobrando…"
                        : splitMode === "BY_ITEM"
                        ? "Cobrar platillos elegidos"
                        : "Confirmar cobro"}
                    </Button>
                  )}

                  {!(payments.length === 1 && payments[0].method === "MERCADOPAGO") && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 gap-2 border-[#009ee3]/60 text-sm font-bold text-[#009ee3] shadow-sm hover:bg-[#009ee3]/10"
                      disabled={mutation.isPending}
                      onClick={() => setIsMpModalOpen(true)}
                    >
                      <QrCodeIcon className="size-4 text-[#009ee3]" />
                      Cobrar con QR Mercado Pago
                    </Button>
                  )}
                </div>
              )}
            </div>
          )
        )}
      </aside>

      <MercadoPagoQrModal
        orderId={orderId}
        tipPercent={tipPercent}
        isOpen={isMpModalOpen}
        onClose={() => setIsMpModalOpen(false)}
        onPaid={() => {
          query.refetch();
          for (const key of [
            queryKeys.orders.all(),
            queryKeys.tables.all(),
            queryKeys.sales.all(),
            queryKeys.analytics.all(),
          ]) {
            client.invalidateQueries({ queryKey: key });
          }
        }}
      />
    </>
  );
}
