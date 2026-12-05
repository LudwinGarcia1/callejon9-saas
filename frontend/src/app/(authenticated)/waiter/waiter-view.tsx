"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArmchairIcon,
  BellRing,
  CalendarClockIcon,
  CheckCircle2Icon,
  ClockIcon,
  SearchIcon,
  SparklesIcon,
  UsersIcon,
  UtensilsIcon,
  WalletIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ScreenShell } from "@/components/layout/screen-shell";
import { Money } from "@/components/shared/money";
import { QueryState } from "@/components/shared/query-state";
import { ReservationsManager } from "@/components/shared/reservations-manager";
import { StatusDot, statusTone } from "@/components/shared/status-badge";
import { useOpenOrders } from "@/hooks/use-open-orders";
import { useWaiterCalls } from "@/hooks/use-waiter-calls";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatShortTime } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import {
  TABLE_STATUS_LABELS,
  type OrderSummaryResponse,
  type TableResponse,
  type TableStatus,
} from "@/lib/types";
import { OpenTableDialog } from "./open-table-dialog";

const TABLES_POLL_INTERVAL_MS = 10_000;
const OPEN_ORDER_STATUSES = new Set(["NEW", "SENT", "READY"]);

type TableFilter = "ALL" | TableStatus;

const TABLE_CTA: Record<TableStatus, string> = {
  FREE: "Abrir mesa",
  OCCUPIED: "Ver comanda",
  RESERVED: "Reservada",
  CLEANING: "En limpieza",
};

/**
 * Tablero interactivo de mesas para meseros y servicio en piso.
 * Muestra ocupacion en vivo, alertas de llamados desde QR, avisos de ordenes
 * listas en cocina y acceso tactil a cada comanda.
 */
export function WaiterView() {
  const router = useRouter();
  const [selectedFreeTable, setSelectedFreeTable] = useState<TableResponse | null>(null);
  const [filter, setFilter] = useState<TableFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showReservations, setShowReservations] = useState(false);

  const tablesQuery = useQuery({
    queryKey: queryKeys.tables.all(),
    queryFn: () => api.get<TableResponse[]>(endpoints.tables.list()),
    refetchInterval: TABLES_POLL_INTERVAL_MS,
  });

  const openOrders = useOpenOrders({ refetchInterval: TABLES_POLL_INTERVAL_MS });
  const { calls } = useWaiterCalls();
  const callingTables = useMemo(() => new Set(calls.map((call) => call.tableId)), [calls]);

  const openOrderByTable = useMemo(() => {
    const index = new Map<string, OrderSummaryResponse>();
    for (const order of openOrders.orders ?? []) {
      if (order.tableId && OPEN_ORDER_STATUSES.has(order.status)) {
        index.set(order.tableId, order);
      }
    }
    return index;
  }, [openOrders.orders]);

  const tables = useMemo(() => tablesQuery.data ?? [], [tablesQuery.data]);
  const occupiedCount = useMemo(
    () => tables.filter((table) => table.status === "OCCUPIED").length,
    [tables],
  );
  const freeCount = useMemo(
    () => tables.filter((table) => table.status === "FREE").length,
    [tables],
  );
  const reservedCount = useMemo(
    () => tables.filter((table) => table.status === "RESERVED").length,
    [tables],
  );
  const readyOrdersCount = useMemo(
    () => [...openOrderByTable.values()].filter((o) => o.status === "READY").length,
    [openOrderByTable],
  );
  const freeSeats = useMemo(
    () => tables.filter((t) => t.status === "FREE").reduce((sum, t) => sum + t.capacity, 0),
    [tables],
  );
  const occupancyPct = tables.length > 0 ? Math.round((occupiedCount / tables.length) * 100) : 0;
  const openTotal = [...openOrderByTable.values()].reduce((sum, order) => sum + order.total, 0);

  const visibleTables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tables
      .filter((table) => {
        if (filter !== "ALL" && table.status !== filter) return false;
        if (!q) return true;
        const order = openOrderByTable.get(table.id);
        return (
          `mesa ${table.number}`.includes(q) ||
          String(table.number).includes(q) ||
          (order?.folio.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        // Mesas llamando al mesero o con orden lista primero
        const aCall = callingTables.has(a.id) ? 0 : 1;
        const bCall = callingTables.has(b.id) ? 0 : 1;
        if (aCall !== bCall) return aCall - bCall;
        return a.number - b.number;
      });
  }, [tables, filter, searchQuery, openOrderByTable, callingTables]);

  function handleTableClick(table: TableResponse) {
    if (table.status === "FREE") {
      setSelectedFreeTable(table);
      return;
    }

    if (table.status !== "OCCUPIED") {
      return;
    }

    const openOrder = openOrderByTable.get(table.id);
    if (!openOrder) {
      toast.error(`No se encontró una orden abierta para la mesa ${table.number}.`);
      return;
    }

    router.push(`/waiter/order/${openOrder.id}`);
  }

  return (
    <ScreenShell
      title="Mesas y Servicio en Piso"
      subtitle="Toca una mesa libre para sentar comensales, o una ocupada para gestionar su comanda."
      contentClassName="flex flex-col gap-5"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {calls.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/45 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-600 dark:text-amber-300">
              <BellRing className="size-3.5 animate-bounce" />
              {calls.length} {calls.length === 1 ? "mesa llama" : "mesas llaman"}
            </span>
          )}
          {readyOrdersCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-600 dark:text-emerald-300">
              <CheckCircle2Icon className="size-3.5" />
              {readyOrdersCount} {readyOrdersCount === 1 ? "orden lista" : "órdenes listas"}
            </span>
          )}
          <Button
            type="button"
            variant={showReservations ? "brand" : "outline"}
            size="sm"
            onClick={() => setShowReservations((prev) => !prev)}
            className="gap-1.5"
          >
            <CalendarClockIcon className="size-3.5" />
            {showReservations ? "Ocultar agenda" : "Reservaciones / Espera"}
          </Button>
        </div>
      }
    >
      {showReservations && <ReservationsManager />}

      {/* 3 TARJETAS DE ESTADO DEL SALON */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-brand/30 bg-gradient-to-br from-brand/10 via-card to-card shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Cuenta abierta en salón
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-brand text-brand-foreground shadow-xs">
                <WalletIcon className="size-4" />
              </span>
            </div>
            <p className="my-2 font-display text-3xl font-bold leading-none text-foreground">
              <Money amount={openTotal} />
            </p>
            <p className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
              {openOrderByTable.size}{" "}
              {openOrderByTable.size === 1 ? "comanda activa" : "comandas activas"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80 shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Ocupación actual
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
                <ArmchairIcon className="size-4" />
              </span>
            </div>
            <div className="my-2 flex items-baseline gap-2">
              <p className="font-display text-3xl font-bold leading-none text-foreground tabular-nums">
                {occupiedCount} / {tables.length}
              </p>
              <span className="font-mono text-xs font-bold text-brand">{occupancyPct}%</span>
            </div>
            <div className="space-y-1 border-t border-border/60 pt-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-brand transition-all duration-300"
                  style={{ width: `${occupancyPct}%` }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/80 shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Disponibilidad inmediata
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <UsersIcon className="size-4" />
              </span>
            </div>
            <div className="my-2 flex items-baseline gap-2">
              <p className="font-display text-3xl font-bold leading-none text-emerald-600 dark:text-emerald-400 tabular-nums">
                {freeCount}
              </p>
              <span className="text-xs text-muted-foreground">
                {freeCount === 1 ? "mesa libre" : "mesas libres"}
              </span>
            </div>
            <p className="border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
              Capacidad libre: <strong className="text-foreground">{freeSeats}</strong> comensales
            </p>
          </CardContent>
        </Card>
      </div>

      {/* BARRA DE BUSQUEDA Y FILTROS DE ESTADO */}
      <Card className="border-border/80 shadow-xs">
        <CardContent className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar mesa o folio..."
              aria-label="Buscar mesa"
              className="h-9 pl-9 pr-8 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Limpiar búsqueda de mesas"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <XIcon className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { value: "ALL", label: "Todas", count: tables.length },
                { value: "FREE", label: "Libres", count: freeCount },
                { value: "OCCUPIED", label: "Ocupadas", count: occupiedCount },
                { value: "RESERVED", label: "Reservadas", count: reservedCount },
              ] as { value: TableFilter; label: string; count: number }[]
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                aria-pressed={filter === option.value}
                className={cn(
                  "focus-sala inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all active:scale-95 lg:h-9",
                  filter === option.value
                    ? "border-brand bg-brand text-brand-foreground shadow-xs"
                    : "border-border bg-background text-muted-foreground hover:border-brand/40 hover:text-foreground",
                )}
              >
                <span>{option.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold",
                    filter === option.value ? "bg-background/20" : "bg-muted",
                  )}
                >
                  {option.count}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* CUADRICULA DE MESAS */}
      <QueryState
        isLoading={tablesQuery.isLoading}
        error={tablesQuery.error}
        isEmpty={tables.length === 0}
        emptyMessage="Todavía no hay mesas registradas."
        skeleton={<TableGridSkeleton />}
      >
        {visibleTables.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-12 text-center">
              <p className="eyebrow">Sin mesas</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ninguna mesa coincide con este filtro.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibleTables.map((table) => (
              <TableCard
                key={table.id}
                table={table}
                order={openOrderByTable.get(table.id) ?? null}
                calling={callingTables.has(table.id)}
                onSelect={() => handleTableClick(table)}
              />
            ))}
          </div>
        )}
      </QueryState>

      <OpenTableDialog
        table={selectedFreeTable}
        onOpenChange={(open) => {
          if (!open) setSelectedFreeTable(null);
        }}
      />
    </ScreenShell>
  );
}

interface TableCardProps {
  table: TableResponse;
  order: OrderSummaryResponse | null;
  calling: boolean;
  onSelect: () => void;
}

function TableCard({ table, order, calling, onSelect }: TableCardProps) {
  const tone = statusTone({ kind: "table", status: table.status });
  const isActionable = table.status === "FREE" || table.status === "OCCUPIED";
  const isOccupied = table.status === "OCCUPIED";
  const isReadyToServe = isOccupied && order?.status === "READY";

  const topStripClass = calling
    ? "bg-amber-500 animate-pulse"
    : isReadyToServe
    ? "bg-emerald-500 animate-pulse"
    : isOccupied
    ? "bg-brand"
    : table.status === "FREE"
    ? "bg-emerald-500/70"
    : "bg-muted-foreground/30";

  return (
    <div
      data-tone={tone}
      role={isActionable ? "button" : undefined}
      tabIndex={isActionable ? 0 : undefined}
      onClick={isActionable ? onSelect : undefined}
      onKeyDown={
        isActionable
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect();
              }
            }
          : undefined
      }
      className={cn(
        "focus-sala group relative flex min-h-[206px] flex-col justify-between overflow-hidden rounded-2xl border outline-none transition-all duration-150",
        calling
          ? "border-amber-500/70 bg-amber-500/[0.08] shadow-md"
          : isOccupied
          ? "border-brand/40 bg-gradient-to-br from-brand/[0.09] via-card to-card shadow-xs"
          : "border-border/80 bg-card shadow-xs",
        isActionable
          ? "cursor-pointer hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-md"
          : "opacity-75",
      )}
    >
      {/* Franja superior de estado */}
      <div className={cn("h-1.5 w-full", topStripClass)} />

      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="eyebrow">Mesa</p>
            <p className="font-display text-[46px] font-bold leading-[0.95] tabular-nums text-foreground">
              {table.number}
            </p>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            {calling ? (
              <span
                data-tone="amber"
                className="inline-flex items-center gap-1 rounded-full border border-amber-500/50 bg-amber-500/20 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-amber-700 dark:text-amber-300 uppercase"
              >
                <BellRing aria-hidden className="size-3 animate-bounce" />
                Llama al mesero
              </span>
            ) : isReadyToServe ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                <SparklesIcon className="size-3" />
                ¡Lista cocina!
              </span>
            ) : (
              <StatusDot />
            )}

            <span className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              <UsersIcon className="size-3" />
              {table.capacity}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold tracking-[0.08em] text-[var(--tone)] uppercase">
              {isOccupied && order?.status === "SENT" && (
                <UtensilsIcon className="size-3 text-amber-500" />
              )}
              {TABLE_STATUS_LABELS[table.status]}
            </span>
            {order ? (
              <Money
                amount={order.total}
                className="font-display text-xl font-bold text-brand"
              />
            ) : (
              <span className="font-display text-xl text-muted-foreground">—</span>
            )}
          </div>

          <p className="flex items-center gap-1 text-xs text-muted-foreground">
            {isOccupied && order ? (
              <>
                <ClockIcon className="size-3 shrink-0" />
                <span className="truncate font-mono text-[11px]">
                  {formatShortTime(order.openedAt)} · {order.folio}
                </span>
              </>
            ) : table.status === "FREE" ? (
              "Lista para recibir comensales"
            ) : table.status === "RESERVED" ? (
              "Apartada para el turno"
            ) : (
              "Pendiente de limpieza"
            )}
          </p>

          {isActionable && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onSelect();
              }}
              className={cn(
                "focus-sala mt-1 h-[48px] rounded-xl text-sm font-bold shadow-xs transition-all active:scale-95 xl:hidden",
                isOccupied
                  ? "bg-brand text-brand-foreground"
                  : "bg-secondary text-secondary-foreground",
              )}
            >
              {TABLE_CTA[table.status]}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function TableGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <div
          key={index}
          className="flex min-h-[206px] flex-col justify-between rounded-2xl border bg-card p-5"
        >
          <Skeleton className="h-11 w-16" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-px w-full" />
            <Skeleton className="h-5 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}
