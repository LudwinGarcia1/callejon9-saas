"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangleIcon,
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  ClockIcon,
  CreditCardIcon,
  HistoryIcon,
  LandmarkIcon,
  LockIcon,
  PlusCircleIcon,
  PrinterIcon,
  ScaleIcon,
  ShieldAlertIcon,
  SmartphoneIcon,
  SparklesIcon,
  UnlockIcon,
  WalletIcon,
} from "lucide-react";
import { toast } from "sonner";

import { ScreenShell } from "@/components/layout/screen-shell";
import { Money } from "@/components/shared/money";
import { QueryState } from "@/components/shared/query-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatCurrency, formatShortTime } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { monogramOf } from "@/lib/tenant-theme";
import {
  PAYMENT_METHOD_LABELS,
  type CashMovementRequest,
  type CashSessionListResponse,
  type CashSessionResponse,
  type CloseCashSessionRequest,
  type OpenCashSessionRequest,
  type PaymentMethod,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { CashDenominationCounter } from "./cash-denomination-counter";

const OPENING_FUND_PRESETS = [0, 500, 1000, 1500, 2000];
const MOVEMENT_AMOUNT_PRESETS = [100, 200, 500, 1000];
const DEPOSIT_REASON_PRESETS = ["Fondo adicional / morralla", "Cambio de billetes", "Reposición de caja"];
const WITHDRAWAL_REASON_PRESETS = ["Pago a proveedor", "Retiro parcial a bóveda", "Compra de insumos"];

const METHOD_STYLE: Record<PaymentMethod, { color: string; icon: typeof BanknoteIcon }> = {
  CASH: { color: "#10b981", icon: BanknoteIcon },
  CARD: { color: "var(--brand, #2a78d6)", icon: CreditCardIcon },
  TRANSFER: { color: "#6366f1", icon: LandmarkIcon },
  MERCADOPAGO: { color: "#009ee3", icon: SmartphoneIcon },
  MIXED: { color: "#f59e0b", icon: SparklesIcon },
};

function formatDuration(openedAt: string, closedAt: string | null): string {
  const start = new Date(openedAt).getTime();
  const end = closedAt ? new Date(closedAt).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return "Recién abierto";
  const totalMinutes = Math.max(1, Math.floor((end - start) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} min`;
  return `${hours}h ${mins}m`;
}

function formatLongDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

type HistoryFilter = "ALL" | "OPEN" | "CLOSED";

export function CashSessionsView() {
  const client = useQueryClient();
  const { user } = useSession();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("ALL");
  const [openingFund, setOpeningFund] = useState("500.00");
  const [movementType, setMovementType] = useState<CashMovementRequest["type"]>("DEPOSIT");
  const [movementAmount, setMovementAmount] = useState("");
  const [movementReason, setMovementReason] = useState("");
  const [countedCash, setCountedCash] = useState("");
  const [closureReason, setClosureReason] = useState("");

  const sessionsQuery = useQuery({
    queryKey: queryKeys.cashSessions.all(),
    queryFn: () => api.get<CashSessionListResponse>(endpoints.cashSessions.list()),
    refetchInterval: 15_000,
  });
  const sessions = useMemo(() => sessionsQuery.data?.sessions ?? [], [sessionsQuery.data?.sessions]);
  const ownOpenSession = sessions.find(
    (session) => session.cashierId === user?.userId && session.closedAt === null,
  );
  const openCount = useMemo(() => sessions.filter((s) => s.closedAt === null).length, [sessions]);

  const filteredSessions = useMemo(() => {
    if (historyFilter === "OPEN") return sessions.filter((s) => s.closedAt === null);
    if (historyFilter === "CLOSED") return sessions.filter((s) => s.closedAt !== null);
    return sessions;
  }, [sessions, historyFilter]);

  useEffect(() => {
    if (selectedId || sessions.length === 0) return;
    const preferred =
      ownOpenSession ?? sessions.find((session) => session.closedAt === null) ?? sessions[0];
    setSelectedId(preferred.id);
  }, [ownOpenSession, selectedId, sessions]);

  const detailQuery = useQuery({
    queryKey: queryKeys.cashSessions.detail(selectedId ?? ""),
    queryFn: () => api.get<CashSessionResponse>(endpoints.cashSessions.detail(selectedId!)),
    enabled: selectedId !== null,
  });
  const session = detailQuery.data;
  const isAdministrator = user?.role === "ADMIN";
  const isOwner = session?.cashierId === user?.userId;
  const canForceClose = isAdministrator && session?.closedAt === null && !isOwner;

  // Reiniciar campos de cierre al cambiar de sesion seleccionada
  useEffect(() => {
    setCountedCash("");
    setClosureReason("");
  }, [selectedId]);

  function refreshSession(updated: CashSessionResponse) {
    setSelectedId(updated.id);
    client.setQueryData(queryKeys.cashSessions.detail(updated.id), updated);
    client.invalidateQueries({ queryKey: queryKeys.cashSessions.all() });
    client.invalidateQueries({ queryKey: queryKeys.cashSessions.detail(updated.id) });
  }

  const openMutation = useMutation({
    mutationFn: (request: OpenCashSessionRequest) =>
      api.post<CashSessionResponse>(endpoints.cashSessions.open(), request),
    onSuccess: (created) => {
      refreshSession(created);
      toast.success("Turno de caja abierto correctamente.");
    },
    onError: (error) => toast.error(error.message),
  });

  const movementMutation = useMutation({
    mutationFn: ({ sessionId, request }: { sessionId: string; request: CashMovementRequest }) =>
      api.post<CashSessionResponse>(endpoints.cashSessions.movements(sessionId), request),
    onSuccess: (updated) => {
      refreshSession(updated);
      setMovementAmount("");
      setMovementReason("");
      toast.success("Movimiento registrado en la bitácora de caja.");
    },
    onError: (error) => toast.error(error.message),
  });

  const closeMutation = useMutation({
    mutationFn: ({
      sessionId,
      request,
      force,
    }: {
      sessionId: string;
      request: CloseCashSessionRequest;
      force: boolean;
    }) =>
      api.post<CashSessionResponse>(
        force
          ? endpoints.cashSessions.forceClose(sessionId)
          : endpoints.cashSessions.close(sessionId),
        request,
      ),
    onSuccess: (closed) => {
      refreshSession(closed);
      setCountedCash("");
      setClosureReason("");
      toast.success("Turno cerrado y arqueo guardado.");
    },
    onError: (error) => toast.error(error.message),
  });

  function submitOpen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(openingFund);
    if (Number.isFinite(amount) && amount >= 0) {
      openMutation.mutate({ openingFund: amount });
    }
  }

  function submitMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    const amount = Number(movementAmount);
    if (!Number.isFinite(amount) || amount <= 0 || !movementReason.trim()) return;
    movementMutation.mutate({
      sessionId: session.id,
      request: { type: movementType, amount, reason: movementReason.trim() },
    });
  }

  function submitClose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    const amount = Number(countedCash);
    if (!Number.isFinite(amount) || amount < 0) return;
    const force = Boolean(canForceClose);
    closeMutation.mutate({
      sessionId: session.id,
      force,
      request: { countedCash: amount, reason: closureReason.trim() || undefined },
    });
  }

  // Vista previa en vivo de la diferencia mientras el cajero ingresa el efectivo contado
  const livePreviewDiff = useMemo(() => {
    if (!session || session.expectedCash === null || countedCash.trim() === "") return null;
    const parsed = Number(countedCash);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return Number((parsed - session.expectedCash).toFixed(2));
  }, [session, countedCash]);

  const reasonPresets =
    movementType === "DEPOSIT" ? DEPOSIT_REASON_PRESETS : WITHDRAWAL_REASON_PRESETS;

  return (
    <ScreenShell
      title="Turnos y Arqueo de Caja"
      subtitle="Control de fondo inicial, movimientos de efectivo, cuadre en vivo y corte Z por turno."
      contentClassName="flex flex-col gap-6"
      actions={
        <div className="flex items-center gap-2.5 print:hidden">
          {openCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
              {openCount} {openCount === 1 ? "caja abierta" : "cajas abiertas"}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            disabled={!session}
            className="gap-1.5 border-brand/30 text-brand hover:border-brand hover:bg-brand/10"
          >
            <PrinterIcon className="size-4" />
            Imprimir Corte Z
          </Button>
        </div>
      }
    >
      {/* Cabecera exclusiva de impresion (Corte Z) */}
      <div className="hidden border-b pb-3 text-center print:block">
        <p className="font-display text-2xl font-bold uppercase">
          {user?.restaurantName ?? "RestoHub"}
        </p>
        {user?.slogan && <p className="text-xs italic text-muted-foreground">{user.slogan}</p>}
        <p className="mt-1 font-mono text-xs uppercase tracking-widest">
          Resumen de Corte de Caja (Corte Z)
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
        {/* COLUMNA PRINCIPAL */}
        <div className="flex min-w-0 flex-col gap-6">
          <QueryState
            isLoading={sessionsQuery.isLoading}
            error={sessionsQuery.error}
            isEmpty={sessionsQuery.data !== undefined && sessions.length === 0}
            emptyMessage="Todavía no hay turnos registrados. Abre tu primer turno de caja desde el panel derecho."
          >
            {session ? (
              <SessionDetails session={session} />
            ) : detailQuery.isError ? (
              <Card className="border-border/80">
                <CardContent className="flex flex-col items-start gap-3 p-6">
                  <QueryState isLoading={false} error={detailQuery.error}>
                    {null}
                  </QueryState>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={detailQuery.isFetching}
                    onClick={() => void detailQuery.refetch()}
                  >
                    {detailQuery.isFetching ? "Cargando…" : "Reintentar"}
                  </Button>
                </CardContent>
              </Card>
            ) : detailQuery.isLoading ? (
              <QueryState isLoading>{null}</QueryState>
            ) : (
              <Card className="border-dashed border-border/80">
                <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                  <WalletIcon className="mb-3 size-8 text-muted-foreground/60" />
                  <p className="eyebrow">Selecciona un turno</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    El arqueo, desglose de cobros y movimientos aparecerán aquí.
                  </p>
                </CardContent>
              </Card>
            )}
          </QueryState>

          {/* PANELES OPERATIVOS (SOLO SI EL TURNO ESTA ABIERTO) */}
          {session?.closedAt === null && (
            <div className="grid gap-6 lg:grid-cols-2 print:hidden">
              {/* 1. MOVIMIENTO MANUAL (DEPOSITO / RETIRO) */}
              <Card className="border-border/80 shadow-xs">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="font-display text-xl">
                        Depósito o retiro de caja
                      </CardTitle>
                      <CardDescription>
                        Registra entradas de cambio o salidas a proveedores con motivo auditado.
                      </CardDescription>
                    </div>
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/12 text-brand">
                      {movementType === "DEPOSIT" ? (
                        <ArrowDownLeftIcon className="size-4 text-emerald-500" />
                      ) : (
                        <ArrowUpRightIcon className="size-4 text-rose-500" />
                      )}
                    </span>
                  </div>
                </CardHeader>
                <CardContent>
                  <form onSubmit={submitMovement} className="flex flex-col gap-4">
                    {/* Selector visual segmentado Depósito / Retiro */}
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">Tipo de movimiento</Label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setMovementType("DEPOSIT")}
                          aria-pressed={movementType === "DEPOSIT"}
                          className={cn(
                            "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all active:scale-[0.98]",
                            movementType === "DEPOSIT"
                              ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shadow-xs"
                              : "border-border bg-muted/20 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <ArrowDownLeftIcon className="size-4" />
                          + Depósito
                        </button>
                        <button
                          type="button"
                          onClick={() => setMovementType("WITHDRAWAL")}
                          aria-pressed={movementType === "WITHDRAWAL"}
                          className={cn(
                            "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition-all active:scale-[0.98]",
                            movementType === "WITHDRAWAL"
                              ? "border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300 shadow-xs"
                              : "border-border bg-muted/20 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <ArrowUpRightIcon className="size-4" />
                          − Retiro
                        </button>
                      </div>
                    </div>

                    {/* Monto + chips rapidos */}
                    <div className="space-y-1.5">
                      <Label htmlFor="movement-amount" className="text-xs text-muted-foreground">
                        Monto (MXN)
                      </Label>
                      <Input
                        id="movement-amount"
                        aria-label="Monto del movimiento"
                        type="number"
                        min="0.01"
                        step="0.01"
                        placeholder="0.00"
                        required
                        value={movementAmount}
                        onChange={(event) => setMovementAmount(event.target.value)}
                        className="font-mono text-base font-semibold"
                      />
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {MOVEMENT_AMOUNT_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setMovementAmount(preset.toFixed(2))}
                            className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-1 font-mono text-[11px] font-semibold text-muted-foreground transition-colors hover:border-brand/50 hover:text-foreground"
                          >
                            ${preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Motivo + sugerencias */}
                    <div className="space-y-1.5">
                      <Label htmlFor="movement-reason" className="text-xs text-muted-foreground">
                        Motivo obligatorio
                      </Label>
                      <Input
                        id="movement-reason"
                        aria-label="Motivo del movimiento"
                        maxLength={250}
                        placeholder="Ej. Pago a proveedor de hielo"
                        required
                        value={movementReason}
                        onChange={(event) => setMovementReason(event.target.value)}
                      />
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {reasonPresets.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => setMovementReason(suggestion)}
                            className="rounded-full border border-border/70 bg-muted/25 px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </div>

                    <Button
                      type="submit"
                      disabled={movementMutation.isPending}
                      className={cn(
                        "w-full font-semibold",
                        movementType === "DEPOSIT"
                          ? "bg-emerald-600 text-white hover:bg-emerald-500"
                          : "bg-rose-600 text-white hover:bg-rose-500",
                      )}
                    >
                      {movementMutation.isPending
                        ? "Registrando…"
                        : movementType === "DEPOSIT"
                        ? "Registrar depósito"
                        : "Registrar retiro"}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* 2. ARQUEO FINAL Y CIERRE DE TURNO */}
              {(isOwner || canForceClose) && (
                <Card
                  className={cn(
                    "border-border/80 shadow-xs",
                    canForceClose
                      ? "border-destructive/40 bg-destructive/[0.02]"
                      : "border-brand/30 bg-gradient-to-br from-brand/[0.05] via-card to-card",
                  )}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <CardTitle className="font-display text-xl">
                          {canForceClose ? "Cierre administrativo" : "Arqueo final y cierre"}
                        </CardTitle>
                        <CardDescription>
                          {canForceClose
                            ? "Estás cerrando el turno de otro cajero; debes indicar un motivo."
                            : "Cuenta el efectivo físico en el cajón para cuadrar y cerrar el turno."}
                        </CardDescription>
                      </div>
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl",
                          canForceClose
                            ? "bg-destructive/15 text-destructive"
                            : "bg-brand text-brand-foreground shadow-xs",
                        )}
                      >
                        {canForceClose ? (
                          <ShieldAlertIcon className="size-4" />
                        ) : (
                          <LockIcon className="size-4" />
                        )}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={submitClose} className="flex flex-col gap-4">
                      {/* Input efectivo contado + boton igualar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Label htmlFor="counted-cash" className="text-xs text-muted-foreground">
                            Efectivo contado en cajón (MXN)
                          </Label>
                          {session.expectedCash !== null && (
                            <button
                              type="button"
                              onClick={() => setCountedCash((session.expectedCash ?? 0).toFixed(2))}
                              className="text-[11px] font-semibold text-brand hover:underline"
                            >
                              Igualar a esperado ({formatCurrency(session.expectedCash)})
                            </button>
                          )}
                        </div>
                        <Input
                          id="counted-cash"
                          aria-label="Efectivo contado"
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder={(session.expectedCash ?? 0).toFixed(2)}
                          required
                          value={countedCash}
                          onChange={(event) => setCountedCash(event.target.value)}
                          className="font-mono text-base font-bold"
                        />
                      </div>

                      {/* Calculadora de denominaciones MXN */}
                      <CashDenominationCounter onTotalChange={(val) => setCountedCash(val)} />

                      {/* Vista previa en vivo del cuadre (Exacto / Sobrante / Faltante) */}
                      {livePreviewDiff !== null && (
                        <div
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold",
                            Math.abs(livePreviewDiff) < 0.005
                              ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                              : livePreviewDiff > 0
                              ? "border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                              : "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300",
                          )}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {Math.abs(livePreviewDiff) < 0.005 ? (
                              <CheckCircle2Icon className="size-4 shrink-0" />
                            ) : (
                              <AlertTriangleIcon className="size-4 shrink-0" />
                            )}
                            {Math.abs(livePreviewDiff) < 0.005
                              ? "Cuadre exacto · Sin diferencia"
                              : livePreviewDiff > 0
                              ? "Sobrante detectado"
                              : "Faltante detectado"}
                          </span>
                          <span className="font-mono text-sm font-bold">
                            {livePreviewDiff > 0 ? "+" : ""}
                            {formatCurrency(livePreviewDiff)}
                          </span>
                        </div>
                      )}

                      {/* Motivo del cierre */}
                      <div className="space-y-1.5">
                        <Label htmlFor="closure-reason" className="text-xs text-muted-foreground">
                          {canForceClose ? "Motivo obligatorio" : "Observaciones del cierre (opcional)"}
                        </Label>
                        <Input
                          id="closure-reason"
                          aria-label="Motivo del cierre"
                          maxLength={250}
                          placeholder={
                            canForceClose
                              ? "Ej. Cierre de fin de jornada por gerencia"
                              : "Ej. Sin novedades, efectivo entregado a gerencia"
                          }
                          required={Boolean(canForceClose)}
                          value={closureReason}
                          onChange={(event) => setClosureReason(event.target.value)}
                        />
                      </div>

                      <Button
                        type="submit"
                        variant={canForceClose ? "destructive" : "brand"}
                        disabled={closeMutation.isPending}
                        className="w-full font-bold shadow-xs"
                      >
                        {closeMutation.isPending
                          ? "Guardando arqueo…"
                          : canForceClose
                          ? "Forzar cierre de turno"
                          : "Cerrar turno y guardar arqueo"}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>

        {/* BARRA LATERAL: ABRIR CAJA + HISTORIAL FILTRABLE */}
        <aside className="flex flex-col gap-5 print:hidden">
          {!ownOpenSession && (
            <Card className="border-brand/35 bg-gradient-to-br from-brand/10 via-card to-card shadow-sm">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="eyebrow text-brand">Nuevo turno</p>
                    <CardTitle className="mt-0.5 font-display text-2xl">Abrir caja</CardTitle>
                  </div>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-brand text-brand-foreground shadow-xs">
                    <UnlockIcon className="size-4" />
                  </span>
                </div>
                <CardDescription>
                  Define el fondo inicial en efectivo para comenzar a cobrar cuentas.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={submitOpen} className="flex flex-col gap-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="opening-fund" className="text-xs text-muted-foreground">
                      Fondo inicial (MXN)
                    </Label>
                    <Input
                      id="opening-fund"
                      aria-label="Fondo inicial"
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={openingFund}
                      onChange={(event) => setOpeningFund(event.target.value)}
                      className="font-mono text-base font-bold"
                    />
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {OPENING_FUND_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setOpeningFund(preset.toFixed(2))}
                          className={cn(
                            "rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold transition-all",
                            Number(openingFund) === preset
                              ? "border-brand bg-brand/15 text-brand"
                              : "border-border/80 bg-background/80 text-muted-foreground hover:border-brand/40 hover:text-foreground",
                          )}
                        >
                          ${preset.toLocaleString("es-MX")}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Button
                    type="submit"
                    variant="brand"
                    disabled={openMutation.isPending}
                    className="w-full gap-1.5 font-bold"
                  >
                    <PlusCircleIcon className="size-4" />
                    {openMutation.isPending ? "Abriendo caja…" : "Abrir turno"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* HISTORIAL DE SESIONES */}
          <Card className="border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HistoryIcon className="size-4 text-brand" />
                  <CardTitle className="font-display text-lg">Historial de turnos</CardTitle>
                </div>
                <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] font-bold text-muted-foreground">
                  {filteredSessions.length}
                </span>
              </div>

              {/* Filtros Todos / Abiertos / Cerrados */}
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-border/70 bg-muted/30 p-0.5 text-[11px]">
                {(
                  [
                    { id: "ALL", label: "Todos" },
                    { id: "OPEN", label: "Abiertos" },
                    { id: "CLOSED", label: "Cerrados" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setHistoryFilter(tab.id)}
                    className={cn(
                      "rounded-md py-1 font-semibold transition-all",
                      historyFilter === tab.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </CardHeader>

            <CardContent className="px-3 pb-3 pt-0">
              {filteredSessions.length === 0 ? (
                <p className="rounded-xl border border-dashed py-6 text-center text-xs text-muted-foreground">
                  No hay sesiones en este filtro.
                </p>
              ) : (
                <ul className="flex max-h-[540px] flex-col gap-1.5 overflow-y-auto pr-0.5">
                  {filteredSessions.map((item) => {
                    const isOpen = item.closedAt === null;
                    const isSelected = selectedId === item.id;
                    const diff = item.difference;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          aria-current={isSelected ? "true" : undefined}
                          className={cn(
                            "focus-sala flex w-full flex-col gap-1.5 rounded-xl border p-3 text-left transition-all",
                            isSelected
                              ? "border-brand bg-brand/10 ring-1 ring-brand/40 shadow-xs"
                              : "border-border/60 bg-muted/15 hover:border-brand/30 hover:bg-muted/35",
                          )}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="flex items-center gap-2 min-w-0">
                              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand/15 font-display text-xs font-bold text-brand">
                                {monogramOf(item.cashierName)}
                              </span>
                              <span className="truncate text-sm font-semibold text-foreground">
                                {item.cashierName}
                              </span>
                            </span>
                            {isOpen ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Abierto
                              </span>
                            ) : (
                              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                Cerrado
                              </span>
                            )}
                          </div>

                          <div className="flex w-full items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span>
                              {new Date(item.openedAt).toLocaleDateString("es-MX")} ·{" "}
                              {formatShortTime(item.openedAt)}
                            </span>
                            {diff !== null && (
                              <span
                                className={cn(
                                  "font-mono font-bold",
                                  Math.abs(diff) < 0.005
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : diff > 0
                                    ? "text-sky-600 dark:text-sky-400"
                                    : "text-rose-600 dark:text-rose-400",
                                )}
                              >
                                {Math.abs(diff) < 0.005
                                  ? "Exacto"
                                  : `${diff > 0 ? "+" : ""}${formatCurrency(diff)}`}
                              </span>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </ScreenShell>
  );
}

/** Detalle completo del turno seleccionado: KPIs, flujo de cajon, pagos y bitacora. */
function SessionDetails({ session }: { session: CashSessionResponse }) {
  const isOpen = session.closedAt === null;

  const cashPaymentsTotal = useMemo(() => {
    const cashRow = session.paymentSummary.find((p) => p.method === "CASH");
    return cashRow ? cashRow.appliedAmount : 0;
  }, [session.paymentSummary]);

  const totalCollected = useMemo(
    () => session.paymentSummary.reduce((sum, p) => sum + p.appliedAmount, 0),
    [session.paymentSummary],
  );
  const totalPaymentCount = useMemo(
    () => session.paymentSummary.reduce((sum, p) => sum + p.paymentCount, 0),
    [session.paymentSummary],
  );

  const depositsTotal = useMemo(
    () =>
      session.movements
        .filter((m) => m.type === "DEPOSIT")
        .reduce((sum, m) => sum + m.amount, 0),
    [session.movements],
  );
  const withdrawalsTotal = useMemo(
    () =>
      session.movements
        .filter((m) => m.type === "WITHDRAWAL")
        .reduce((sum, m) => sum + m.amount, 0),
    [session.movements],
  );

  const diffStatus = useMemo(() => {
    if (session.difference === null) return "pending" as const;
    if (Math.abs(session.difference) < 0.005) return "exact" as const;
    return session.difference > 0 ? ("surplus" as const) : ("shortage" as const);
  }, [session.difference]);

  return (
    <Card className="overflow-hidden border-border/80 shadow-xs print:border-0 print:shadow-none">
      {/* CABECERA DEL TURNO */}
      <CardHeader className="border-b border-border/70 bg-gradient-to-r from-brand/[0.08] via-card to-card pb-4 print:bg-none">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand font-display text-xl font-bold text-brand-foreground shadow-sm">
              {monogramOf(session.cashierName)}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-brand">
                  {session.cashierName}
                </span>
                <span className="text-muted-foreground">•</span>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <ClockIcon className="size-3" />
                  {formatDuration(session.openedAt, session.closedAt)}
                </span>
              </div>
              <h2 className="mt-0.5 font-display text-2xl font-bold capitalize leading-tight text-foreground sm:text-3xl">
                {formatLongDate(session.openedAt)}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Apertura: <strong className="font-mono text-foreground">{formatShortTime(session.openedAt)}</strong>
                {session.closedAt ? (
                  <>
                    {" · "}Cierre:{" "}
                    <strong className="font-mono text-foreground">
                      {formatShortTime(session.closedAt)}
                    </strong>
                  </>
                ) : (
                  " · Recibiendo cobros"
                )}
              </p>
            </div>
          </div>

          {/* Pildora de estado del turno / cuadre */}
          <div className="flex items-center gap-2">
            {isOpen ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                Turno en curso
              </span>
            ) : diffStatus === "exact" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2Icon className="size-3.5" />
                Cuadre exacto
              </span>
            ) : diffStatus === "surplus" ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/15 px-3 py-1 text-xs font-bold text-sky-700 dark:text-sky-300">
                <AlertTriangleIcon className="size-3.5" />
                Sobrante al cierre
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/35 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-700 dark:text-rose-300">
                <AlertTriangleIcon className="size-3.5" />
                Faltante al cierre
              </span>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-6 p-5 sm:p-6">
        {/* 4 TARJETAS KPI DEL ARQUEO */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <CashKpiCard
            label="Fondo inicial"
            amount={session.openingFund}
            hint="Base al abrir cajón"
            icon={WalletIcon}
          />
          <CashKpiCard
            label="Efectivo esperado"
            amount={session.expectedCash}
            hint="Calculado en cajón"
            icon={BanknoteIcon}
            highlighted
          />
          <CashKpiCard
            label="Efectivo contado"
            amount={session.countedCash}
            hint={isOpen ? "Pendiente de cierre" : "Declarado al cerrar"}
            icon={ScaleIcon}
          />
          <CashKpiCard
            label="Diferencia"
            amount={session.difference}
            hint={
              diffStatus === "pending"
                ? "Se calcula al cerrar"
                : diffStatus === "exact"
                ? "Cuadre perfecto"
                : diffStatus === "surplus"
                ? "Efectivo sobrante"
                : "Efectivo faltante"
            }
            icon={diffStatus === "exact" ? CheckCircle2Icon : AlertTriangleIcon}
            tone={diffStatus}
          />
        </div>

        {/* FLUJO MATEMATICO DEL CAJON (ECUACION VISUAL) */}
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
          <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Desglose del efectivo esperado en cajón
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <FlowPill label="Fondo" amount={session.openingFund} />
            <span className="font-mono font-bold text-muted-foreground">+</span>
            <FlowPill label="Cobros efectivo" amount={cashPaymentsTotal} tone="emerald" />
            <span className="font-mono font-bold text-muted-foreground">+</span>
            <FlowPill label="Depósitos" amount={depositsTotal} tone="emerald" />
            <span className="font-mono font-bold text-muted-foreground">−</span>
            <FlowPill label="Retiros" amount={withdrawalsTotal} tone="rose" />
            <span className="font-mono font-bold text-muted-foreground">=</span>
            <FlowPill label="Esperado" amount={session.expectedCash ?? 0} tone="brand" />
          </div>
        </div>

        {/* DESGLOSE POR METODO DE PAGO Y BITACORA DE MOVIMIENTOS */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* METODOS DE PAGO */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Cobros por método de pago</p>
              {totalCollected > 0 && (
                <span className="font-mono text-xs font-bold text-foreground">
                  Total: {formatCurrency(totalCollected)} ({totalPaymentCount})
                </span>
              )}
            </div>

            {session.paymentSummary.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/15 py-8 text-center">
                <CreditCardIcon className="mb-2 size-6 text-muted-foreground/50" />
                <p className="text-xs text-muted-foreground">
                  Todavía no hay cobros asociados a este turno.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Barra apilada proporcional */}
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted p-0.5 gap-0.5">
                  {session.paymentSummary.map((payment) => {
                    const share =
                      totalCollected > 0 ? (payment.appliedAmount / totalCollected) * 100 : 0;
                    const cfg = METHOD_STYLE[payment.method] ?? METHOD_STYLE.CARD;
                    return (
                      <div
                        key={payment.method}
                        title={`${PAYMENT_METHOD_LABELS[payment.method]}: ${share.toFixed(1)}%`}
                        className="h-full first:rounded-l-full last:rounded-r-full transition-all"
                        style={{ width: `${Math.max(3, share)}%`, backgroundColor: cfg.color }}
                      />
                    );
                  })}
                </div>

                {/* Filas de metodos */}
                <ul className="space-y-2">
                  {session.paymentSummary.map((payment) => {
                    const share =
                      totalCollected > 0 ? (payment.appliedAmount / totalCollected) * 100 : 0;
                    const cfg = METHOD_STYLE[payment.method] ?? METHOD_STYLE.CARD;
                    const Icon = cfg.icon;
                    return (
                      <li
                        key={payment.method}
                        className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 text-sm"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white"
                            style={{ backgroundColor: cfg.color }}
                          >
                            <Icon className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">
                              {PAYMENT_METHOD_LABELS[payment.method]}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {payment.paymentCount}{" "}
                              {payment.paymentCount === 1 ? "pago" : "pagos"} · {share.toFixed(1)}%
                            </p>
                          </div>
                        </div>
                        <Money
                          amount={payment.appliedAmount}
                          className="font-mono text-sm font-bold text-foreground shrink-0"
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          {/* BITACORA DE MOVIMIENTOS */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="eyebrow">Bitácora de efectivo</p>
              {session.movements.length > 0 && (
                <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                  {session.movements.length}{" "}
                  {session.movements.length === 1 ? "movimiento" : "movimientos"}
                </span>
              )}
            </div>

            {session.movements.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/15 py-8 text-center">
                <BanknoteIcon className="mb-2 size-6 text-muted-foreground/50" />
                <p className="text-xs text-muted-foreground">
                  Sin depósitos ni retiros manuales en este turno.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {session.movements.map((movement) => {
                  const isDeposit = movement.type === "DEPOSIT";
                  return (
                    <li
                      key={movement.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 text-sm"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span
                          className={cn(
                            "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg",
                            isDeposit
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-rose-500/15 text-rose-600 dark:text-rose-400",
                          )}
                        >
                          {isDeposit ? (
                            <ArrowDownLeftIcon className="size-3.5" />
                          ) : (
                            <ArrowUpRightIcon className="size-3.5" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground">
                            {isDeposit ? "Depósito" : "Retiro"} ·{" "}
                            <span className="font-normal text-muted-foreground">
                              {movement.reason}
                            </span>
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                            {formatShortTime(movement.createdAt)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 font-mono text-sm font-bold",
                          isDeposit
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400",
                        )}
                      >
                        {isDeposit ? "+" : "−"}
                        {formatCurrency(movement.amount)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* MOTIVO DE CIERRE SI EXISTE */}
        {session.closureReason && (
          <div className="rounded-xl border border-border/70 bg-muted/25 px-4 py-3 text-xs">
            <span className="font-bold uppercase tracking-wider text-muted-foreground">
              Observaciones del cierre:{" "}
            </span>
            <span className="text-foreground">{session.closureReason}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

interface CashKpiCardProps {
  label: string;
  amount: number | null;
  hint: string;
  icon: typeof WalletIcon;
  highlighted?: boolean;
  tone?: "pending" | "exact" | "surplus" | "shortage";
}

function CashKpiCard({ label, amount, hint, icon: Icon, highlighted, tone }: CashKpiCardProps) {
  const valueClass =
    tone === "exact"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "surplus"
      ? "text-sky-600 dark:text-sky-400"
      : tone === "shortage"
      ? "text-rose-600 dark:text-rose-400"
      : "text-foreground";

  return (
    <div
      className={cn(
        "flex flex-col justify-between rounded-xl border p-4 transition-all",
        highlighted
          ? "border-brand/35 bg-gradient-to-br from-brand/10 via-card to-card shadow-xs"
          : "border-border/75 bg-muted/20",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <span
          className={cn(
            "flex size-7 items-center justify-center rounded-lg",
            highlighted ? "bg-brand text-brand-foreground" : "bg-background/80 text-brand",
          )}
        >
          <Icon className="size-3.5" />
        </span>
      </div>

      <div className="my-2">
        {amount === null ? (
          <span className="block font-display text-2xl font-bold text-muted-foreground">
            Pendiente
          </span>
        ) : (
          <Money
            amount={amount}
            className={cn("block font-display text-2xl font-bold leading-none", valueClass)}
          />
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function FlowPill({
  label,
  amount,
  tone = "default",
}: {
  label: string;
  amount: number;
  tone?: "default" | "emerald" | "rose" | "brand";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1",
        tone === "brand"
          ? "border-brand/40 bg-brand/12 text-brand font-bold"
          : tone === "emerald"
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : tone === "rose"
          ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          : "border-border/70 bg-background text-foreground",
      )}
    >
      <span className="text-[11px] opacity-80">{label}:</span>
      <span className="font-mono font-bold">{formatCurrency(amount)}</span>
    </span>
  );
}
