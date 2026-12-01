"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  ChefHatIcon,
  ClockIcon,
  FlameIcon,
  MessageSquareWarningIcon,
  RadioIcon,
  UtensilsIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ScreenShell, ScreenMetric } from "@/components/layout/screen-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryState } from "@/components/shared/query-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { useKitchenChannel } from "@/hooks/use-kitchen-channel";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { elapsedLabel, orderAge, type OrderAge } from "@/lib/kitchen-timing";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import {
  KITCHEN_STATUS_LABELS,
  type KitchenItemResponse,
  type KitchenItemStatus,
  type KitchenOrderResponse,
  type TableResponse,
  type UpdateKitchenItemStatusRequest,
} from "@/lib/types";

const KITCHEN_POLL_INTERVAL_MS = 5_000;
const KITCHEN_POLL_INTERVAL_LIVE_MS = 30_000;
const CLOCK_TICK_MS = 30_000;

const AGE_CARD_STYLES: Record<OrderAge, string> = {
  normal: "border-border/80",
  warning: "border-2 border-amber-500/80 shadow-amber-500/10",
  critical: "border-2 border-rose-500 bg-rose-500/[0.08] shadow-rose-500/15",
};

const AGE_STRIP_STYLES: Record<OrderAge, string> = {
  normal: "bg-brand",
  warning: "bg-amber-500",
  critical: "bg-rose-500 animate-pulse",
};

const AGE_PILL_STYLES: Record<OrderAge, string> = {
  normal: "border-border/80 bg-muted/40 text-muted-foreground",
  warning: "border-amber-500/50 bg-amber-500/15 text-amber-300 font-bold",
  critical: "border-rose-500/60 bg-rose-500/20 text-rose-300 font-extrabold",
};

const FORWARD_SEQUENCE: KitchenItemStatus[] = [
  "PENDING",
  "IN_PREPARATION",
  "READY",
  "DELIVERED",
];

type KitchenFilter = "ALL" | "PENDING" | "IN_PREPARATION" | "URGENT";

function nextKitchenStatus(current: KitchenItemStatus): KitchenItemStatus | null {
  const index = FORWARD_SEQUENCE.indexOf(current);
  return index === -1 || index === FORWARD_SEQUENCE.length - 1
    ? null
    : FORWARD_SEQUENCE[index + 1];
}

function isReadyOrBeyond(status: KitchenItemStatus): boolean {
  return status === "READY" || status === "DELIVERED";
}

export function KitchenView() {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const [filter, setFilter] = useState<KitchenFilter>("ALL");

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);

  const { connected } = useKitchenChannel(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.orders() });
  });

  const ordersQuery = useQuery({
    queryKey: queryKeys.kitchen.orders(),
    queryFn: () => api.get<KitchenOrderResponse[]>(endpoints.kitchen.orders()),
    refetchInterval: connected ? KITCHEN_POLL_INTERVAL_LIVE_MS : KITCHEN_POLL_INTERVAL_MS,
    refetchIntervalInBackground: false,
  });

  const tablesQuery = useQuery({
    queryKey: queryKeys.tables.all(),
    queryFn: () => api.get<TableResponse[]>(endpoints.tables.list()),
  });

  const advanceItemMutation = useMutation({
    mutationFn: ({ itemId, status }: { itemId: string; status: KitchenItemStatus }) =>
      api.post<KitchenItemResponse>(endpoints.kitchen.itemStatus(itemId), {
        status,
      } satisfies UpdateKitchenItemStatusRequest),
    onSuccess: (updatedItem) => {
      const orders = queryClient.getQueryData<KitchenOrderResponse[]>(
        queryKeys.kitchen.orders(),
      );
      const order = orders?.find((candidate) => candidate.id === updatedItem.orderId);

      queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.orders() });
      toast.success(
        `${updatedItem.productName} -> ${KITCHEN_STATUS_LABELS[updatedItem.kitchenStatus]}.`,
      );

      if (
        order?.items.every((item) =>
          item.id === updatedItem.id
            ? isReadyOrBeyond(updatedItem.kitchenStatus)
            : isReadyOrBeyond(item.kitchenStatus),
        ) &&
        updatedItem.kitchenStatus === "READY"
      ) {
        toast.info(
          `Todos los productos de la orden ${order.folio} están listos. Pasará a "Lista" en el tablero.`,
        );
      }
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "No se pudo actualizar el producto.");
    },
  });

  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);

  const stats = useMemo(() => {
    let pendingItems = 0;
    let prepItems = 0;
    let urgentOrders = 0;
    for (const order of orders) {
      const age = orderAge(order.sentToKitchenAt, now);
      if (age !== "normal") urgentOrders++;
      for (const item of order.items) {
        if (item.kitchenStatus === "PENDING") pendingItems += item.quantity;
        if (item.kitchenStatus === "IN_PREPARATION") prepItems += item.quantity;
      }
    }
    return { pendingItems, prepItems, urgentOrders };
  }, [orders, now]);

  const visibleOrders = useMemo(() => {
    return orders.filter((order) => {
      if (filter === "URGENT") return orderAge(order.sentToKitchenAt, now) !== "normal";
      if (filter === "PENDING") return order.items.some((i) => i.kitchenStatus === "PENDING");
      if (filter === "IN_PREPARATION") {
        return order.items.some((i) => i.kitchenStatus === "IN_PREPARATION");
      }
      return true;
    });
  }, [orders, filter, now]);

  function tableLabel(tableId: string | null): string {
    if (!tableId) return "Para llevar";
    const table = tablesQuery.data?.find((candidate) => candidate.id === tableId);
    return table ? `Mesa ${table.number}` : "Mesa";
  }

  return (
    <div className="flex flex-1 flex-col bg-background text-foreground" data-density="spacious">
      <ScreenShell
        title="Cocina · KDS"
        subtitle="Comandas ordenadas por antigüedad con control de tiempos y notas destacadas."
        contentClassName="flex flex-col gap-5"
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider",
                connected
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                  : "border-amber-500/40 bg-amber-500/15 text-amber-400",
              )}
            >
              <RadioIcon className={cn("size-3.5", connected && "animate-pulse")} />
              {connected ? "En vivo" : "Auto-refresco"}
            </span>
            <ScreenMetric label="Comandas" value={ordersQuery.data?.length ?? "—"} accent />
          </div>
        }
      >
        {/* BARRA DE RESUMEN Y FILTROS DE ESTACION */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/80 p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-muted/30 px-3 py-1.5 font-semibold">
              <UtensilsIcon className="size-3.5 text-brand" />
              Pendientes: <strong className="font-mono text-foreground">{stats.pendingItems}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-border/70 bg-muted/30 px-3 py-1.5 font-semibold">
              <FlameIcon className="size-3.5 text-amber-400" />
              En fuego: <strong className="font-mono text-foreground">{stats.prepItems}</strong>
            </span>
            {stats.urgentOrders > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 font-bold text-rose-300">
                <AlertTriangleIcon className="size-3.5 animate-pulse" />
                {stats.urgentOrders}{" "}
                {stats.urgentOrders === 1 ? "comanda demorada" : "comandas demoradas"}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ALL", label: `Todas (${orders.length})` },
                { id: "PENDING", label: "Por iniciar" },
                { id: "IN_PREPARATION", label: "En preparación" },
                ...(stats.urgentOrders > 0
                  ? [{ id: "URGENT" as const, label: `Urgentes (${stats.urgentOrders})` }]
                  : []),
              ] as { id: KitchenFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-xl border px-3 py-1.5 text-xs font-bold transition-all active:scale-95",
                  filter === tab.id
                    ? "border-brand bg-brand text-brand-foreground shadow-xs"
                    : "border-border/80 bg-background/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <QueryState
          isLoading={ordersQuery.isLoading}
          error={ordersQuery.error}
          isEmpty={orders.length === 0}
          emptyMessage="No hay órdenes en cocina en este momento. ¡Cocina despejada!"
          skeleton={<BoardSkeleton />}
        >
          {visibleOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-card/40 py-14 text-center">
              <ChefHatIcon className="mb-3 size-9 text-muted-foreground/60" />
              <p className="text-base font-semibold text-foreground">
                No hay comandas en este filtro
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setFilter("ALL")}
              >
                Ver todas las comandas
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {visibleOrders.map((order) => {
                const age = orderAge(order.sentToKitchenAt, now);
                const totalItems = order.items.length;
                const doneItems = order.items.filter((i) => isReadyOrBeyond(i.kitchenStatus)).length;
                const progressPct = totalItems > 0 ? (doneItems / totalItems) * 100 : 0;

                return (
                  <article
                    key={order.id}
                    className={cn(
                      "flex flex-col overflow-hidden rounded-2xl border bg-card shadow-md transition-all",
                      AGE_CARD_STYLES[age],
                    )}
                  >
                    {/* Franja superior de urgencia */}
                    <div className={cn("h-1.5 w-full", AGE_STRIP_STYLES[age])} />

                    <div className="flex flex-1 flex-col p-5">
                      <header className="flex items-start justify-between gap-3 border-b border-border/70 pb-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-brand/15 px-2 py-0.5 font-mono text-xs font-bold text-brand">
                              {order.folio}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs",
                                AGE_PILL_STYLES[age],
                              )}
                            >
                              <ClockIcon className="size-3" />
                              {elapsedLabel(order.sentToKitchenAt, now)}
                            </span>
                          </div>
                          <p className="mt-2 font-display text-[32px] font-bold leading-none text-foreground">
                            {tableLabel(order.tableId)}
                          </p>
                        </div>
                        <StatusBadge kind="order" status={order.status} />
                      </header>

                      {/* Barra de progreso de la comanda */}
                      <div className="my-3 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span className="font-semibold">Progreso de comanda</span>
                          <span className="font-mono font-bold text-foreground">
                            {doneItems} / {totalItems} listos
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Platillos de la comanda */}
                      <div className="flex flex-1 flex-col divide-y divide-dotted divide-border-strong">
                        {order.items.map((item) => {
                          const next = nextKitchenStatus(item.kitchenStatus);
                          const isPending =
                            advanceItemMutation.isPending &&
                            advanceItemMutation.variables?.itemId === item.id;
                          const done = isReadyOrBeyond(item.kitchenStatus);

                          return (
                            <div
                              key={item.id}
                              className={cn(
                                "flex flex-col gap-3 py-4 first:pt-2 last:pb-0 transition-opacity",
                                done && "opacity-55",
                              )}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <p className="flex items-baseline gap-2 text-[17px] font-semibold leading-snug text-foreground">
                                    <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-brand/15 px-2 py-0.5 font-mono text-sm font-extrabold text-brand">
                                      {item.quantity}×
                                    </span>
                                    <span className={cn(done && "line-through")}>
                                      {item.productName}
                                    </span>
                                  </p>
                                  {item.notes && (
                                    <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-200">
                                      <MessageSquareWarningIcon className="mt-0.5 size-4 shrink-0 text-amber-400" />
                                      <span>{item.notes}</span>
                                    </div>
                                  )}
                                </div>
                                <StatusBadge kind="kitchen" status={item.kitchenStatus} />
                              </div>

                              {next && (
                                <Button
                                  variant={
                                    next === "IN_PREPARATION"
                                      ? "brand"
                                      : next === "READY"
                                      ? "default"
                                      : "outline"
                                  }
                                  disabled={isPending}
                                  className={cn(
                                    "h-[var(--control-height)] w-full gap-2 text-[length:var(--density-text-base)] font-bold shadow-xs",
                                    next === "READY" &&
                                      "bg-emerald-600 text-white hover:bg-emerald-500",
                                  )}
                                  onClick={() =>
                                    advanceItemMutation.mutate({ itemId: item.id, status: next })
                                  }
                                >
                                  {next === "READY" && <CheckCircle2Icon className="size-5" />}
                                  {next === "IN_PREPARATION" && <FlameIcon className="size-5" />}
                                  {isPending
                                    ? "Actualizando…"
                                    : `Marcar como ${KITCHEN_STATUS_LABELS[next]}`}
                                </Button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </QueryState>
      </ScreenShell>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <Skeleton key={index} className="h-64 w-full rounded-2xl" />
      ))}
    </div>
  );
}
