"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArmchairIcon,
  CheckCircle2Icon,
  ClockIcon,
  ReceiptIcon,
  SearchIcon,
  ShoppingBagIcon,
  WalletIcon,
  XIcon,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { TenantBadge } from "@/components/layout/tenant-badge";
import { Money } from "@/components/shared/money";
import { QueryState } from "@/components/shared/query-state";
import { statusLabel, statusTone } from "@/components/shared/status-badge";
import { useOpenOrders } from "@/hooks/use-open-orders";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatShortTime } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import type { TableResponse } from "@/lib/types";
import { CheckoutPanel } from "./checkout-panel";

const PAYABLE_STATUSES = new Set(["SENT", "READY"]);
const ORDERS_POLL_INTERVAL_MS = 10_000;

type QueueFilter = "ALL" | "READY" | "SENT";

/**
 * Estacion de Caja en tres columnas: cola de cobro filtrable, detalle/pagos
 * interactivos y resumen ejecutivo con boton de cobro y pasarela Mercado Pago.
 */
export function CashierView() {
  const { user } = useSession();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const ordersQuery = useOpenOrders({ refetchInterval: ORDERS_POLL_INTERVAL_MS });
  const tablesQuery = useQuery({
    queryKey: queryKeys.tables.all(),
    queryFn: () => api.get<TableResponse[]>(endpoints.tables.list()),
  });

  const payableOrders = useMemo(
    () => (ordersQuery.orders ?? []).filter((order) => PAYABLE_STATUSES.has(order.status)),
    [ordersQuery.orders],
  );
  const payableTotal = useMemo(
    () => payableOrders.reduce((sum, order) => sum + order.total, 0),
    [payableOrders],
  );
  const readyCount = useMemo(
    () => payableOrders.filter((o) => o.status === "READY").length,
    [payableOrders],
  );
  const sentCount = payableOrders.length - readyCount;

  const tableById = useMemo(() => {
    const map = new Map<string, TableResponse>();
    for (const t of tablesQuery.data ?? []) {
      map.set(t.id, t);
    }
    return map;
  }, [tablesQuery.data]);

  function tableLabel(tableId: string | null): string {
    if (!tableId) return "Para llevar";
    const table = tableById.get(tableId);
    return table ? `Mesa ${table.number}` : "Mesa";
  }

  const visibleOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payableOrders.filter((order) => {
      if (queueFilter !== "ALL" && order.status !== queueFilter) return false;
      if (!q) return true;
      const label = tableLabel(order.tableId).toLowerCase();
      return label.includes(q) || order.folio.toLowerCase().includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payableOrders, queueFilter, searchQuery, tableById]);

  return (
    <div className="flex flex-1 flex-col bg-background text-foreground xl:grid xl:grid-cols-[350px_minmax(0,1fr)_410px]">
      {/* COLUMNA 1: COLA DE CUENTAS POR COBRAR */}
      <section className="flex flex-col bg-surface-alt xl:border-r">
        <div className="relative overflow-hidden border-b px-5 pt-5 pb-4">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-10 -right-10 size-40 rounded-full blur-3xl opacity-15"
            style={{ backgroundColor: "var(--brand)" }}
          />
          <TenantBadge
            restaurantName={user?.restaurantName}
            logoUrl={user?.logoUrl}
            slogan={user?.slogan}
            size="sm"
            className="relative mb-4"
          />
          <div className="relative flex items-baseline justify-between gap-2">
            <p className="eyebrow">
              Por cobrar · {payableOrders.length}{" "}
              {payableOrders.length === 1 ? "cuenta" : "cuentas"}
            </p>
            {readyCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                {readyCount} {readyCount === 1 ? "lista" : "listas"}
              </span>
            )}
          </div>
          <Money
            amount={payableTotal}
            className="relative mt-1 block font-display text-[38px] font-bold leading-none text-brand-strong"
          />

          {/* Buscador y filtros de cola */}
          <div className="relative mt-4 flex flex-col gap-2">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar mesa o folio..."
                aria-label="Buscar cuenta en caja"
                className="h-8 pl-8 pr-7 text-xs bg-background/60"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <XIcon className="size-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg border border-border/70 bg-background/50 p-0.5 text-[11px]">
              {(
                [
                  { id: "ALL", label: `Todas (${payableOrders.length})` },
                  { id: "READY", label: `Listas (${readyCount})` },
                  { id: "SENT", label: `Cocina (${sentCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setQueueFilter(tab.id)}
                  className={cn(
                    "rounded-md py-1 font-semibold transition-all",
                    queueFilter === tab.id
                      ? "bg-brand text-brand-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto p-3">
          <QueryState
            isLoading={ordersQuery.isLoading}
            error={ordersQuery.error}
            isEmpty={payableOrders.length === 0}
            emptyMessage="Ninguna orden por cobrar en este momento."
            skeleton={
              <div className="flex flex-col gap-2 p-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-[78px] w-full rounded-xl" />
                ))}
              </div>
            }
          >
            {visibleOrders.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Sin cuentas en este filtro.
              </div>
            ) : (
              visibleOrders.map((order) => {
                const isSelected = selectedOrderId === order.id;
                const isReady = order.status === "READY";
                const isTakeout = !order.tableId;
                return (
                  <button
                    key={order.id}
                    type="button"
                    data-tone={statusTone({ kind: "order", status: order.status })}
                    onClick={() => setSelectedOrderId(order.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      "focus-sala flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-all",
                      isSelected
                        ? "border-brand bg-brand/12 ring-1 ring-brand/40 shadow-sm"
                        : "border-border/70 bg-card/70 hover:border-brand/40 hover:bg-card",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            "flex size-8 shrink-0 items-center justify-center rounded-lg",
                            isSelected
                              ? "bg-brand text-brand-foreground"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {isTakeout ? (
                            <ShoppingBagIcon className="size-4" />
                          ) : (
                            <ArmchairIcon className="size-4" />
                          )}
                        </span>
                        <span className="truncate text-sm font-bold text-foreground">
                          {tableLabel(order.tableId)}
                        </span>
                      </span>
                      <Money
                        amount={order.total}
                        className="font-display text-2xl font-bold leading-none text-foreground"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="size-3" />
                        {order.folio} · {formatShortTime(order.openedAt)}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold",
                          isReady
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-amber-500/15 text-amber-400",
                        )}
                      >
                        {isReady && <CheckCircle2Icon className="size-2.5" />}
                        {statusLabel({ kind: "order", status: order.status })}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </QueryState>
        </div>
      </section>

      {selectedOrderId ? (
        <CheckoutPanel key={selectedOrderId} orderId={selectedOrderId} />
      ) : (
        <div className="flex items-center justify-center px-7 py-16 xl:col-span-2">
          <div className="flex max-w-sm flex-col items-center rounded-2xl border border-dashed border-border/80 bg-card/40 px-8 py-12 text-center">
            <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-brand/15 text-brand">
              <WalletIcon className="size-7" />
            </div>
            <p className="eyebrow text-brand">Estación de caja lista</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-foreground">
              Selecciona una cuenta
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Elige una orden de la cola izquierda para revisar partidas, dividir pagos, calcular
              cambio o cobrar con QR de Mercado Pago.
            </p>
            {payableOrders.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedOrderId(payableOrders[0].id)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-brand-foreground shadow-xs hover:bg-brand/90"
              >
                <ReceiptIcon className="size-3.5" />
                Abrir primera cuenta ({tableLabel(payableOrders[0].tableId)})
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
