"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangleIcon,
  ArrowDownLeftIcon,
  ArrowUpDownIcon,
  ArrowUpRightIcon,
  BoxesIcon,
  CalendarIcon,
  CheckCircle2Icon,
  DownloadIcon,
  FlameIcon,
  PackageCheckIcon,
  PencilIcon,
  PlusCircleIcon,
  ScaleIcon,
  SearchIcon,
  ShoppingCartIcon,
  TrendingUpIcon,
  WalletIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { ScreenShell } from "@/components/layout/screen-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Money } from "@/components/shared/money";
import { QueryState } from "@/components/shared/query-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { useSession } from "@/hooks/use-session";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatCurrency, formatShortDate, formatShortTime, todayIsoDate } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import {
  MOVEMENT_TYPE_LABELS,
  STOCK_LEVEL_LABELS,
  type InventoryItemResponse,
  type InventoryMovementRow,
  type InventoryMovementType,
  type StockLevel,
  type UpdateInventoryItemStatusRequest,
} from "@/lib/types";
import { CreateItemDialog } from "./create-item-dialog";
import { EditItemDialog } from "./edit-item-dialog";
import { RegisterMovementDialog } from "./register-movement-dialog";

type StockFilter = "ALL" | "ALERT" | "OK" | "INACTIVE";
type SortBy = "ALERTS_FIRST" | "VALUE_DESC" | "NAME_ASC" | "STOCK_ASC";

const LEVEL_PRIORITY: Record<StockLevel, number> = {
  NEGATIVE: 0,
  LOW: 1,
  OK: 2,
};

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function firstDayOfIsoMonth(isoDate: string): string {
  const [y, m] = isoDate.split("-");
  return `${y}-${m}-01`;
}

/** Porcentaje visual para la barra de salud del stock frente a su minimo (2x minimo = 100%). */
function stockFillPercent(item: InventoryItemResponse): number {
  if (item.stock <= 0) return 0;
  if (item.minStock <= 0) return 100;
  return Math.min(100, Math.max(6, (item.stock / (item.minStock * 2)) * 100));
}

/**
 * Centro de Control de Inventario:
 * KPIs de capital y salud de stock, alertas accionables de resurtido en 1 clic,
 * catalogo filtrable con barras de nivel, exportacion CSV y bitacora auditable.
 */
export function InventoryView() {
  const { user } = useSession();
  const queryClient = useQueryClient();

  const [editingItem, setEditingItem] = useState<InventoryItemResponse | null>(null);
  const [movementModal, setMovementModal] = useState<{
    item: InventoryItemResponse;
    initialType: InventoryMovementType;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortBy>("ALERTS_FIRST");

  const canManageCatalog = user?.role === "ADMIN";

  const itemsQuery = useQuery({
    queryKey: queryKeys.inventory.items(canManageCatalog),
    queryFn: () =>
      api.get<InventoryItemResponse[]>(endpoints.inventory.items(), {
        includeInactive: canManageCatalog,
      }),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ itemId, active }: { itemId: string; active: boolean }) =>
      api.patch<InventoryItemResponse>(endpoints.inventory.updateItemStatus(itemId), {
        active,
      } satisfies UpdateInventoryItemStatusRequest),
    onSuccess: (item) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items(true) });
      toast.success(
        item.active ? `Insumo "${item.name}" activado.` : `Insumo "${item.name}" dado de baja.`,
      );
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError ? error.message : "No se pudo actualizar el insumo.",
      );
    },
  });

  const items = useMemo(() => itemsQuery.data ?? [], [itemsQuery.data]);
  const activeItems = useMemo(() => items.filter((item) => item.active), [items]);
  const inactiveCount = items.length - activeItems.length;

  const alertItems = useMemo(
    () =>
      activeItems
        .filter((item) => item.level !== "OK")
        .sort((a, b) => LEVEL_PRIORITY[a.level] - LEVEL_PRIORITY[b.level] || a.stock - b.stock),
    [activeItems],
  );
  const negativeCount = useMemo(
    () => activeItems.filter((item) => item.level === "NEGATIVE").length,
    [activeItems],
  );
  const lowCount = useMemo(
    () => activeItems.filter((item) => item.level === "LOW").length,
    [activeItems],
  );
  const okCount = activeItems.length - alertItems.length;

  /** Valor total del inventario activo (stock * unitCost). */
  const inventoryValue = useMemo(
    () => activeItems.reduce((sum, item) => sum + Math.max(0, item.stock) * item.unitCost, 0),
    [activeItems],
  );

  /** Insumo con mayor capital invertido en bodega. */
  const topValueItem = useMemo(() => {
    if (activeItems.length === 0) return null;
    return activeItems.reduce((best, cur) => {
      const curVal = Math.max(0, cur.stock) * cur.unitCost;
      const bestVal = Math.max(0, best.stock) * best.unitCost;
      return curVal > bestVal ? cur : best;
    }, activeItems[0]);
  }, [activeItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (stockFilter === "ALERT" && (!item.active || item.level === "OK")) return false;
      if (stockFilter === "OK" && (!item.active || item.level !== "OK")) return false;
      if (stockFilter === "INACTIVE" && item.active) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.unit.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "ALERTS_FIRST") {
        if (a.active !== b.active) return a.active ? -1 : 1;
        const diff = LEVEL_PRIORITY[a.level] - LEVEL_PRIORITY[b.level];
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      if (sortBy === "VALUE_DESC") {
        return b.stock * b.unitCost - a.stock * a.unitCost;
      }
      if (sortBy === "STOCK_ASC") {
        return a.stock - b.stock;
      }
      return a.name.localeCompare(b.name);
    });
  }, [items, searchQuery, stockFilter, sortBy]);

  function handleExportCsv() {
    if (items.length === 0) return;
    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const today = todayIsoDate(user?.timezone);
    const rows = [
      [
        "Insumo",
        "Unidad",
        "Stock Actual",
        "Stock Minimo",
        "Nivel",
        "Costo Unitario",
        "Valor Total",
        "Estado",
        "Resurtido Sugerido",
      ]
        .map(escape)
        .join(","),
      ...items.map((it) => {
        const suggestedReorder =
          it.active && it.minStock > 0 && it.stock < it.minStock
            ? Number((it.minStock * 2 - Math.max(0, it.stock)).toFixed(3))
            : 0;
        return [
          it.name,
          it.unit,
          it.stock,
          it.minStock,
          STOCK_LEVEL_LABELS[it.level],
          it.unitCost.toFixed(2),
          (Math.max(0, it.stock) * it.unitCost).toFixed(2),
          it.active ? "Activo" : "Inactivo",
          suggestedReorder,
        ]
          .map(escape)
          .join(",");
      }),
    ];

    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `inventario-restohub-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("Reporte de inventario CSV descargado.");
  }

  return (
    <ScreenShell
      title="Control de Inventario"
      subtitle="Existencias en tiempo real, alertas de resurtido, mermas y bitácora auditable de insumos."
      contentClassName="flex flex-col gap-6"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {!itemsQuery.isLoading && (
            alertItems.length > 0 ? (
              <button
                type="button"
                onClick={() => setStockFilter("ALERT")}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300 transition-colors hover:bg-amber-500/25"
              >
                <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
                {alertItems.length} {alertItems.length === 1 ? "insumo en alerta" : "insumos en alerta"}
              </button>
            ) : items.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2Icon className="size-3.5" />
                Stock saludable
              </span>
            ) : null
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={items.length === 0}
            className="gap-1.5 border-brand/30 text-brand hover:border-brand hover:bg-brand/10"
          >
            <DownloadIcon className="size-4" />
            Exportar CSV
          </Button>
          {canManageCatalog && <CreateItemDialog />}
        </div>
      }
    >
      {/* 4 TARJETAS KPI EJECUTIVAS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Valor total del inventario */}
        <Card className="border-brand/30 bg-gradient-to-br from-brand/10 via-card to-card shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Valor del inventario
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-brand text-brand-foreground shadow-xs">
                <WalletIcon className="size-4" />
              </span>
            </div>
            <div className="my-2">
              <p className="font-display text-3xl font-bold leading-none text-foreground">
                {itemsQuery.isLoading ? "…" : <Money amount={inventoryValue} />}
              </p>
            </div>
            <p className="border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
              Capital activo en <strong className="text-foreground">{activeItems.length}</strong>{" "}
              {activeItems.length === 1 ? "insumo" : "insumos"}
            </p>
          </CardContent>
        </Card>

        {/* KPI 2: Salud del catalogo */}
        <Card className="border-border/80 shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Catálogo y salud
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
                <BoxesIcon className="size-4" />
              </span>
            </div>
            <div className="my-2 flex items-baseline gap-2">
              <p className="font-display text-3xl font-bold leading-none text-foreground">
                {itemsQuery.isLoading ? "…" : activeItems.length}
              </p>
              <span className="text-xs text-muted-foreground">
                activos{inactiveCount > 0 ? ` · ${inactiveCount} baja` : ""}
              </span>
            </div>
            <div className="space-y-1.5 border-t border-border/60 pt-2.5">
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted gap-0.5">
                {activeItems.length > 0 && (
                  <>
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${(okCount / activeItems.length) * 100}%` }}
                    />
                    <div
                      className="h-full bg-amber-500 transition-all"
                      style={{ width: `${(lowCount / activeItems.length) * 100}%` }}
                    />
                    <div
                      className="h-full bg-rose-500 transition-all"
                      style={{ width: `${(negativeCount / activeItems.length) * 100}%` }}
                    />
                  </>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {okCount} suficientes · {lowCount} bajos · {negativeCount} negativos
              </p>
            </div>
          </CardContent>
        </Card>

        {/* KPI 3: En alerta (clickable para filtrar) */}
        <Card
          onClick={() => alertItems.length > 0 && setStockFilter("ALERT")}
          className={cn(
            "border-border/80 shadow-xs transition-all",
            alertItems.length > 0 &&
              "cursor-pointer border-amber-500/35 bg-gradient-to-br from-amber-500/10 via-card to-card hover:border-amber-500/60",
          )}
        >
          <CardContent className="flex h-full flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Requieren resurtido
              </span>
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-xl",
                  alertItems.length > 0
                    ? "bg-amber-500/20 text-amber-600 dark:text-amber-400"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
                )}
              >
                {alertItems.length > 0 ? (
                  <AlertTriangleIcon className="size-4" />
                ) : (
                  <PackageCheckIcon className="size-4" />
                )}
              </span>
            </div>
            <div className="my-2">
              <p
                className={cn(
                  "font-display text-3xl font-bold leading-none",
                  alertItems.length > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400",
                )}
              >
                {itemsQuery.isLoading ? "…" : alertItems.length}
              </p>
            </div>
            <p className="border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
              {alertItems.length > 0
                ? "Haz clic para ver la lista de resurtido"
                : "Todos los insumos sobre su mínimo"}
            </p>
          </CardContent>
        </Card>

        {/* KPI 4: Insumo de mayor valor */}
        <Card className="border-border/80 shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Mayor capital en bodega
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
                <TrendingUpIcon className="size-4" />
              </span>
            </div>
            <div className="my-2">
              {topValueItem && topValueItem.stock * topValueItem.unitCost > 0 ? (
                <>
                  <p className="truncate font-display text-xl font-bold leading-tight text-foreground">
                    {topValueItem.name}
                  </p>
                  <p className="mt-1 font-mono text-xs font-semibold text-brand">
                    {formatCurrency(Math.max(0, topValueItem.stock) * topValueItem.unitCost)}
                  </p>
                </>
              ) : (
                <p className="font-display text-xl font-semibold text-muted-foreground">
                  Sin valuación
                </p>
              )}
            </div>
            <p className="border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
              {topValueItem && inventoryValue > 0
                ? `${(((Math.max(0, topValueItem.stock) * topValueItem.unitCost) / inventoryValue) * 100).toFixed(1)}% del valor total`
                : "Captura costo unitario en tus insumos"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* BANNER ACCIONABLE DE RESURTIDO URGENTE */}
      {alertItems.length > 0 && (
        <section
          aria-label="Alertas de resurtido"
          className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/12 via-card to-card p-4 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-7 items-center justify-center rounded-lg bg-amber-500 text-neutral-950">
                <ShoppingCartIcon className="size-4" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold leading-tight text-foreground">
                  Lista rápida de resurtido
                </h2>
                <p className="text-xs text-muted-foreground">
                  Insumos debajo de su stock mínimo — registra una entrada en 1 clic al recibir proveedor.
                </p>
              </div>
            </div>
            {alertItems.length > 4 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStockFilter("ALERT")}
                className="h-7 text-xs"
              >
                Ver los {alertItems.length} insumos
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {alertItems.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border/80 bg-card/90 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-foreground">{item.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                    <strong
                      className={
                        item.level === "NEGATIVE"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-amber-600 dark:text-amber-400"
                      }
                    >
                      {item.stock} {item.unit}
                    </strong>{" "}
                    / mín. {item.minStock}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="brand"
                  onClick={() => setMovementModal({ item, initialType: "IN" })}
                  className="h-7 shrink-0 gap-1 px-2.5 text-[11px] font-bold"
                >
                  <PlusCircleIcon className="size-3" />
                  Reabastecer
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* PESTAÑAS PRINCIPALES: CATALOGO DE INSUMOS / BITACORA DE MOVIMIENTOS */}
      <Tabs defaultValue="items" className="flex flex-col gap-4">
        <TabsList>
          <TabsTrigger value="items">Catálogo de insumos ({items.length})</TabsTrigger>
          <TabsTrigger value="movements">Bitácora de movimientos</TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="flex flex-col gap-4">
          {/* BARRA DE BUSQUEDA, FILTROS Y ORDEN */}
          <Card className="border-border/80 shadow-xs">
            <CardContent className="p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                {/* Buscador */}
                <div className="relative flex-1 lg:max-w-sm">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar insumo o unidad..."
                    aria-label="Buscar insumo"
                    className="h-9 pl-9 pr-8 text-xs"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <XIcon className="size-3.5" />
                    </button>
                  )}
                </div>

                {/* Filtros de estado + selector de orden */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-wrap gap-1 rounded-lg border border-border/80 bg-muted/30 p-0.5 text-xs">
                    {(
                      [
                        { id: "ALL", label: `Todos (${items.length})` },
                        { id: "ALERT", label: `En alerta (${alertItems.length})` },
                        { id: "OK", label: `Suficientes (${okCount})` },
                        ...(canManageCatalog && inactiveCount > 0
                          ? [{ id: "INACTIVE" as const, label: `Baja (${inactiveCount})` }]
                          : []),
                      ] as { id: StockFilter; label: string }[]
                    ).map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setStockFilter(pill.id)}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                          stockFilter === pill.id
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex items-center gap-1.5">
                    <ArrowUpDownIcon className="size-3.5 text-muted-foreground" />
                    <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortBy)}>
                      <SelectTrigger className="h-9 w-44 text-xs" aria-label="Ordenar insumos">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALERTS_FIRST">Alertas primero</SelectItem>
                        <SelectItem value="VALUE_DESC">Mayor valor total</SelectItem>
                        <SelectItem value="STOCK_ASC">Menor existencia</SelectItem>
                        <SelectItem value="NAME_ASC">Nombre (A–Z)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* TABLA DE INSUMOS CON BARRAS VISUALES DE STOCK */}
          <Card className="border-border/80 shadow-xs">
            <CardContent className="p-0 sm:p-4">
              <QueryState
                isLoading={itemsQuery.isLoading}
                error={itemsQuery.error}
                isEmpty={items.length === 0}
                emptyMessage={
                  canManageCatalog
                    ? "Todavía no hay insumos. Crea el primero con el botón de arriba."
                    : "Todavía no hay insumos. Pide a un administrador que los dé de alta."
                }
              >
                {filteredItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <BoxesIcon className="mb-2 size-7 text-muted-foreground/50" />
                    <p className="text-sm font-semibold text-foreground">
                      Sin insumos que coincidan con el filtro
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => {
                        setSearchQuery("");
                        setStockFilter("ALL");
                      }}
                    >
                      Limpiar filtros
                    </Button>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Insumo</TableHead>
                        <TableHead className="min-w-[180px]">Existencia y nivel</TableHead>
                        <TableHead className="text-right">Mínimo</TableHead>
                        <TableHead className="text-right">Costo unit.</TableHead>
                        <TableHead className="text-right">Valor total</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredItems.map((item) => {
                        const isTogglingThisRow =
                          toggleActiveMutation.isPending &&
                          toggleActiveMutation.variables?.itemId === item.id;
                        const fillPct = stockFillPercent(item);
                        const totalVal = Math.max(0, item.stock) * item.unitCost;
                        const barColor =
                          item.level === "NEGATIVE"
                            ? "bg-rose-500"
                            : item.level === "LOW"
                            ? "bg-amber-500"
                            : "bg-emerald-500";

                        return (
                          <TableRow
                            key={item.id}
                            className={cn(
                              !item.active && "opacity-60",
                              item.active && item.level === "NEGATIVE" && "bg-rose-500/[0.06]",
                              item.active && item.level === "LOW" && "bg-amber-500/[0.04]",
                            )}
                          >
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-foreground">{item.name}</span>
                                <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                                  {item.unit}
                                </span>
                                {canManageCatalog && !item.active && (
                                  <Badge variant="outline" className="text-[10px]">
                                    Inactivo
                                  </Badge>
                                )}
                              </div>
                            </TableCell>

                            <TableCell>
                              <div className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-sm font-bold text-foreground">
                                    {item.stock}{" "}
                                    <span className="text-xs font-normal text-muted-foreground">
                                      {item.unit}
                                    </span>
                                  </span>
                                  <StatusBadge kind="stock" status={item.level} />
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                  <div
                                    className={cn("h-full rounded-full transition-all duration-300", barColor)}
                                    style={{ width: `${fillPct}%` }}
                                  />
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="text-right font-mono text-xs text-muted-foreground">
                              {item.minStock > 0 ? `${item.minStock} ${item.unit}` : "—"}
                            </TableCell>

                            <TableCell className="text-right font-mono text-xs">
                              <Money amount={item.unitCost} />
                            </TableCell>

                            <TableCell className="text-right font-mono text-sm font-semibold text-foreground">
                              <Money amount={totalVal} />
                            </TableCell>

                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="brand"
                                  disabled={!item.active}
                                  onClick={() => setMovementModal({ item, initialType: "IN" })}
                                  className="h-8 gap-1 px-2.5 text-xs font-semibold"
                                >
                                  <ArrowDownLeftIcon className="size-3.5" />
                                  Movimiento
                                </Button>
                                {canManageCatalog && (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => setEditingItem(item)}
                                      className="h-8 gap-1 px-2.5 text-xs"
                                    >
                                      <PencilIcon className="size-3" />
                                      Editar
                                    </Button>
                                    <Button
                                      variant={item.active ? "destructive" : "outline"}
                                      size="sm"
                                      disabled={isTogglingThisRow}
                                      onClick={() =>
                                        toggleActiveMutation.mutate({
                                          itemId: item.id,
                                          active: !item.active,
                                        })
                                      }
                                      className="h-8 px-2.5 text-xs"
                                    >
                                      {isTogglingThisRow
                                        ? "Guardando…"
                                        : item.active
                                        ? "Dar de baja"
                                        : "Reactivar"}
                                    </Button>
                                  </>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </QueryState>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movements" className="flex flex-col gap-4">
          <MovementsPanel items={items} />
        </TabsContent>
      </Tabs>

      <EditItemDialog
        key={`edit-${editingItem?.id ?? "none"}`}
        item={editingItem}
        onOpenChange={(open) => {
          if (!open) setEditingItem(null);
        }}
      />

      <RegisterMovementDialog
        key={`move-${movementModal?.item.id ?? "none"}-${movementModal?.initialType ?? "IN"}`}
        item={movementModal?.item ?? null}
        initialType={movementModal?.initialType ?? "IN"}
        onOpenChange={(open) => {
          if (!open) setMovementModal(null);
        }}
      />
    </ScreenShell>
  );
}

interface MovementsPanelProps {
  items: InventoryItemResponse[];
}

const ALL_ITEMS = "all";
type MovementPreset = "today" | "7d" | "30d" | "month" | "custom";
type MovementTypeFilter = "ALL" | InventoryMovementType;

const MOVEMENT_ICON: Record<InventoryMovementType, { icon: typeof ArrowDownLeftIcon; cls: string }> = {
  IN: {
    icon: ArrowDownLeftIcon,
    cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  },
  OUT: {
    icon: ArrowUpRightIcon,
    cls: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  },
  WASTE: {
    icon: FlameIcon,
    cls: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
  },
  ADJUSTMENT: {
    icon: ScaleIcon,
    cls: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  },
};

function MovementsPanel({ items }: MovementsPanelProps) {
  const { user } = useSession();
  const today = todayIsoDate(user?.timezone);
  const [range, setRange] = useState({ from: today, to: today });
  const [preset, setPreset] = useState<MovementPreset>("today");
  const [itemId, setItemId] = useState<string>(ALL_ITEMS);
  const [typeFilter, setTypeFilter] = useState<MovementTypeFilter>("ALL");

  const movementsQuery = useQuery({
    queryKey: queryKeys.inventory.movements(
      range.from,
      range.to,
      itemId === ALL_ITEMS ? undefined : itemId,
    ),
    queryFn: () =>
      api.get<InventoryMovementRow[]>(endpoints.inventory.movements(), {
        from: range.from,
        to: range.to,
        itemId: itemId === ALL_ITEMS ? undefined : itemId,
      }),
  });

  function applyPreset(next: Exclude<MovementPreset, "custom">) {
    setPreset(next);
    if (next === "today") {
      setRange({ from: today, to: today });
    } else if (next === "7d") {
      setRange({ from: shiftIsoDate(today, -6), to: today });
    } else if (next === "30d") {
      setRange({ from: shiftIsoDate(today, -29), to: today });
    } else if (next === "month") {
      setRange({ from: firstDayOfIsoMonth(today), to: today });
    }
  }

  function handleRangeSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setPreset("custom");
    setRange({
      from: String(formData.get("from") || today),
      to: String(formData.get("to") || today),
    });
  }

  const allMovements = useMemo(() => movementsQuery.data ?? [], [movementsQuery.data]);
  const visibleMovements = useMemo(
    () =>
      typeFilter === "ALL"
        ? allMovements
        : allMovements.filter((m) => m.movementType === typeFilter),
    [allMovements, typeFilter],
  );

  const counts = useMemo(() => {
    let entries = 0;
    let exits = 0;
    let wastes = 0;
    let adjustments = 0;
    for (const m of allMovements) {
      if (m.movementType === "IN") entries++;
      else if (m.movementType === "OUT") exits++;
      else if (m.movementType === "WASTE") wastes++;
      else if (m.movementType === "ADJUSTMENT") adjustments++;
    }
    return { entries, exits, wastes, adjustments };
  }, [allMovements]);

  return (
    <div className="flex flex-col gap-4">
      {/* FILTROS RAPIDOS + PERSONALIZADO */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-display text-lg">Filtros de bitácora</CardTitle>
              <CardDescription>
                Consulta entradas de proveedores, consumos operativos, mermas y conteos físicos.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "today", label: "Hoy" },
                  { id: "7d", label: "7 días" },
                  { id: "30d", label: "30 días" },
                  { id: "month", label: "Este mes" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all",
                    preset === p.id
                      ? "border-brand bg-brand text-brand-foreground shadow-xs"
                      : "border-border bg-background text-muted-foreground hover:border-brand/40 hover:text-foreground",
                  )}
                >
                  <CalendarIcon className="size-3" />
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleRangeSubmit} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label htmlFor="movements-from" className="text-xs text-muted-foreground">
                Desde
              </Label>
              <Input
                id="movements-from"
                name="from"
                type="date"
                key={`mfrom-${range.from}`}
                defaultValue={range.from}
                required
                className="h-9 w-36 text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="movements-to" className="text-xs text-muted-foreground">
                Hasta
              </Label>
              <Input
                id="movements-to"
                name="to"
                type="date"
                key={`mto-${range.to}`}
                defaultValue={range.to}
                required
                className="h-9 w-36 text-xs"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="movements-item" className="text-xs text-muted-foreground">
                Insumo
              </Label>
              <Select value={itemId} onValueChange={setItemId}>
                <SelectTrigger id="movements-item" className="h-9 w-52 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_ITEMS}>Todos los insumos</SelectItem>
                  {items.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" size="sm" variant="brand" className="h-9 font-semibold">
              Buscar
            </Button>
          </form>

          {/* Resumen rapido por tipo (clickable para filtrar la tabla) */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3 text-xs">
            {(
              [
                { id: "ALL", label: "Todos", count: allMovements.length, cls: "border-border" },
                {
                  id: "IN",
                  label: "Entradas",
                  count: counts.entries,
                  cls: "border-emerald-500/30 text-emerald-700 dark:text-emerald-300",
                },
                {
                  id: "OUT",
                  label: "Salidas",
                  count: counts.exits,
                  cls: "border-amber-500/30 text-amber-700 dark:text-amber-300",
                },
                {
                  id: "WASTE",
                  label: "Mermas",
                  count: counts.wastes,
                  cls: "border-rose-500/30 text-rose-700 dark:text-rose-300",
                },
                {
                  id: "ADJUSTMENT",
                  label: "Ajustes",
                  count: counts.adjustments,
                  cls: "border-indigo-500/30 text-indigo-700 dark:text-indigo-300",
                },
              ] as { id: MovementTypeFilter; label: string; count: number; cls: string }[]
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setTypeFilter(chip.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold transition-all",
                  typeFilter === chip.id
                    ? "border-brand bg-brand/15 text-brand shadow-xs"
                    : cn("bg-muted/20 text-muted-foreground hover:bg-muted/40", chip.cls),
                )}
              >
                <span>{chip.label}</span>
                <span className="rounded-full bg-background/80 px-1.5 py-0.2 font-mono text-[10px]">
                  {chip.count}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* TABLA DE MOVIMIENTOS */}
      <Card className="border-border/80 shadow-xs">
        <CardContent className="p-0 sm:p-4">
          <QueryState
            isLoading={movementsQuery.isLoading}
            error={movementsQuery.error}
            isEmpty={visibleMovements.length === 0}
            emptyMessage="No hay movimientos registrados para los filtros seleccionados."
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha y hora</TableHead>
                  <TableHead>Insumo</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Impacto</TableHead>
                  <TableHead>Motivo</TableHead>
                  <TableHead>Registró</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleMovements.map((movement) => {
                  const visual = MOVEMENT_ICON[movement.movementType];
                  const Icon = visual.icon;
                  return (
                    <TableRow key={movement.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                        {formatShortDate(movement.createdAt)} · {formatShortTime(movement.createdAt)}
                      </TableCell>
                      <TableCell className="font-semibold text-foreground">
                        {movement.itemName}
                      </TableCell>
                      <TableCell>
                        <div className="inline-flex items-center gap-2">
                          <span
                            className={cn(
                              "flex size-6 items-center justify-center rounded-md",
                              visual.cls,
                            )}
                          >
                            <Icon className="size-3.5" />
                          </span>
                          <StatusBadge kind="movement" status={movement.movementType} />
                        </div>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-mono text-sm font-bold whitespace-nowrap",
                          movement.signedQuantity < 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-emerald-600 dark:text-emerald-400",
                        )}
                      >
                        {movement.signedQuantity > 0 ? "+" : ""}
                        {movement.signedQuantity} {movement.unit}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                        {movement.reason ?? MOVEMENT_TYPE_LABELS[movement.movementType]}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {movement.userName ?? "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </QueryState>
        </CardContent>
      </Card>
    </div>
  );
}
