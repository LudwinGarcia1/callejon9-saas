"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import {
  ArmchairIcon,
  BanknoteIcon,
  CalendarIcon,
  CreditCardIcon,
  DownloadIcon,
  LandmarkIcon,
  ReceiptIcon,
  SearchIcon,
  ShoppingBagIcon,
  SmartphoneIcon,
  SparklesIcon,
  TicketIcon,
  TrendingUpIcon,
  WalletIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScreenShell } from "@/components/layout/screen-shell";
import { Money } from "@/components/shared/money";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { QueryState } from "@/components/shared/query-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { TicketSummary } from "@/components/shared/ticket-summary";
import { useSession } from "@/hooks/use-session";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatCurrency, formatShortDate, formatShortTime, todayIsoDate } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { monogramOf } from "@/lib/tenant-theme";
import { cn } from "@/lib/utils";
import {
  PAYMENT_METHOD_LABELS,
  type PaymentMethod,
  type SaleHistoryRow,
  type SalesHistoryResponse,
  type TicketResponse,
} from "@/lib/types";

/** Filas por pagina del historial; el resumen del rango no depende de esto. */
const SALES_PAGE_SIZE = 25;

type DatePreset = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";

const METHOD_VISUAL: Record<PaymentMethod, { color: string; icon: typeof BanknoteIcon }> = {
  CASH: { color: "#10b981", icon: BanknoteIcon },
  CARD: { color: "var(--brand, #2a78d6)", icon: CreditCardIcon },
  TRANSFER: { color: "#6366f1", icon: LandmarkIcon },
  MERCADOPAGO: { color: "#009ee3", icon: SmartphoneIcon },
  MIXED: { color: "#f59e0b", icon: SparklesIcon },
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

/**
 * Pantalla de historial de ventas: KPIs del rango, desglose interactivo por
 * metodo de pago, filtros rapidos de fecha, busqueda por folio, exportacion CSV
 * y visor sticky de tickets con impresion termica 80mm / PDF.
 */
export function HistoryView() {
  const { user } = useSession();
  const today = todayIsoDate(user?.timezone);
  const [range, setRange] = useState({ from: today, to: today });
  const [activePreset, setActivePreset] = useState<DatePreset>("today");
  const [page, setPage] = useState(0);
  const [selectedSale, setSelectedSale] = useState<SaleHistoryRow | null>(null);
  const [folioResult, setFolioResult] = useState<TicketResponse | null>(null);
  const [tableSearch, setTableSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<"ALL" | PaymentMethod>("ALL");

  const salesQuery = useQuery({
    queryKey: queryKeys.sales.history(range.from, range.to, page, SALES_PAGE_SIZE),
    queryFn: () =>
      api.get<SalesHistoryResponse>(endpoints.sales.history(), {
        from: range.from,
        to: range.to,
        page,
        size: SALES_PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });

  const folioMutation = useMutation({
    mutationFn: (folio: string) => api.get<TicketResponse>(endpoints.tickets.byFolio(), { folio }),
    onSuccess: (ticket) => {
      setFolioResult(ticket);
      setSelectedSale(null);
    },
    onError: (error) => {
      toast.error(
        error instanceof ApiError && error.status === 404
          ? "No existe ningún ticket con ese folio."
          : "No se pudo buscar el ticket.",
      );
    },
  });

  const salesPage = salesQuery.data?.sales;
  const sales = useMemo(() => salesPage?.content ?? [], [salesPage?.content]);
  const summary = salesQuery.data?.summary;
  const paymentMix = useMemo(() => salesQuery.data?.paymentMix ?? [], [salesQuery.data?.paymentMix]);

  const totalMixAmount = useMemo(
    () => paymentMix.reduce((sum, p) => sum + p.total, 0),
    [paymentMix],
  );

  const visibleTips = useMemo(
    () => sales.reduce((sum, s) => sum + (s.tip ?? 0), 0),
    [sales],
  );

  const filteredSales = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return sales.filter((sale) => {
      if (methodFilter !== "ALL" && sale.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      const tableText = sale.tableNumber !== null ? `mesa ${sale.tableNumber}` : "para llevar";
      return (
        sale.orderFolio.toLowerCase().includes(q) ||
        tableText.includes(q) ||
        (sale.cashierName ?? "").toLowerCase().includes(q)
      );
    });
  }, [sales, tableSearch, methodFilter]);

  function applyPreset(preset: Exclude<DatePreset, "custom">) {
    setActivePreset(preset);
    setPage(0);
    if (preset === "today") {
      setRange({ from: today, to: today });
    } else if (preset === "yesterday") {
      const y = shiftIsoDate(today, -1);
      setRange({ from: y, to: y });
    } else if (preset === "7d") {
      setRange({ from: shiftIsoDate(today, -6), to: today });
    } else if (preset === "30d") {
      setRange({ from: shiftIsoDate(today, -29), to: today });
    } else if (preset === "month") {
      setRange({ from: firstDayOfIsoMonth(today), to: today });
    }
  }

  function handleRangeSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const from = String(formData.get("from") || today);
    const to = String(formData.get("to") || today);
    setActivePreset("custom");
    setRange({ from, to });
    setPage(0);
  }

  function handleFolioSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const folio = String(formData.get("folio") ?? "").trim();
    if (!folio) return;
    folioMutation.mutate(folio);
  }

  function handleSelectSale(sale: SaleHistoryRow) {
    setSelectedSale(sale);
    setFolioResult(null);
  }

  function handleExportCsv() {
    if (sales.length === 0) return;
    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      ["Orden", "Mesa", "Cajero", "Metodo de pago", "Subtotal", "Propina", "Total", "Fecha"]
        .map(escape)
        .join(","),
      ...filteredSales.map((s) =>
        [
          s.orderFolio,
          s.tableNumber !== null ? `Mesa ${s.tableNumber}` : "Para llevar",
          s.cashierName ?? "",
          PAYMENT_METHOD_LABELS[s.paymentMethod],
          s.subtotal.toFixed(2),
          s.tip.toFixed(2),
          s.total.toFixed(2),
          `${formatShortDate(s.createdAt)} ${formatShortTime(s.createdAt)}`,
        ]
          .map(escape)
          .join(","),
      ),
    ];

    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `historial-ventas-${range.from}-a-${range.to}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("Historial exportado en CSV.");
  }

  const totalCount = summary?.count ?? 0;
  const totalAmount = summary?.total ?? 0;
  const avgTicket = totalCount > 0 ? totalAmount / totalCount : 0;

  return (
    <ScreenShell
      title="Historial de ventas"
      subtitle="Audita cada cuenta cobrada, reimprime tickets en 80mm o PDF y filtra por método o folio."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          disabled={filteredSales.length === 0}
          className="gap-1.5 border-brand/30 text-brand hover:border-brand hover:bg-brand/10"
        >
          <DownloadIcon className="size-4" />
          Exportar CSV
        </Button>
      }
      contentClassName="flex flex-col gap-6"
    >
      {/* 3 TARJETAS KPI DEL RANGO + DESGLOSE VISUAL DE PAGOS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-brand/30 bg-gradient-to-br from-brand/10 via-card to-card shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Ingresos del periodo
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-brand text-brand-foreground shadow-xs">
                <WalletIcon className="size-4" />
              </span>
            </div>
            <p className="my-2 font-display text-3xl font-bold leading-none text-foreground">
              <Money amount={totalAmount} />
            </p>
            <p className="border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
              {visibleTips > 0
                ? `Incluye ${formatCurrency(visibleTips)} en propinas en esta página`
                : `Rango: ${range.from} → ${range.to}`}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80 shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Cuentas cerradas
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
                <ReceiptIcon className="size-4" />
              </span>
            </div>
            <p className="my-2 font-display text-3xl font-bold leading-none text-foreground tabular-nums">
              {totalCount}
            </p>
            <p className="border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
              Mostrando {filteredSales.length} de {sales.length} en la página actual
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80 shadow-xs">
          <CardContent className="flex h-full flex-col justify-between p-5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Ticket promedio
              </span>
              <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
                <TrendingUpIcon className="size-4" />
              </span>
            </div>
            <p className="my-2 font-display text-3xl font-bold leading-none text-foreground">
              {totalCount > 0 ? <Money amount={avgTicket} /> : "—"}
            </p>
            <p className="border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
              {totalCount > 0 ? "Consumo promedio por cuenta cobrada" : "Sin cobros en este rango"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* DESGLOSE INTERACTIVO POR METODO DE PAGO */}
      <section aria-label="Desglose de pagos" className={cn(paymentMix.length === 0 && "hidden")}>
        <Card className="border-border/80 shadow-xs">
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Desglose por método de pago
              </span>
              {methodFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setMethodFilter("ALL")}
                  className="text-xs font-semibold text-brand hover:underline"
                >
                  Mostrar todos los métodos
                </button>
              )}
            </div>

            {/* Barra proporcional */}
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted p-0.5 gap-0.5">
              {paymentMix.map((payment) => {
                const pct = totalMixAmount > 0 ? (payment.total / totalMixAmount) * 100 : 0;
                const cfg = METHOD_VISUAL[payment.method] ?? METHOD_VISUAL.CARD;
                return (
                  <div
                    key={payment.method}
                    className="h-full first:rounded-l-full last:rounded-r-full transition-all"
                    style={{ width: `${Math.max(3, pct)}%`, backgroundColor: cfg.color }}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {paymentMix.map((payment) => {
                const pct = totalMixAmount > 0 ? (payment.total / totalMixAmount) * 100 : 0;
                const cfg = METHOD_VISUAL[payment.method] ?? METHOD_VISUAL.CARD;
                const Icon = cfg.icon;
                const isSelected = methodFilter === payment.method;
                return (
                  <button
                    key={payment.method}
                    type="button"
                    onClick={() =>
                      setMethodFilter(isSelected ? "ALL" : payment.method)
                    }
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all active:scale-[0.99]",
                      isSelected
                        ? "border-brand bg-brand/10 ring-1 ring-brand/40 shadow-xs"
                        : "border-border/70 bg-muted/20 hover:border-brand/40 hover:bg-muted/35",
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: cfg.color }}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <StatusBadge kind="payment" status={payment.method} />
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {payment.count} {payment.count === 1 ? "pago" : "pagos"} · {pct.toFixed(1)}%
                        </p>
                      </div>
                    </div>
                    <Money
                      amount={payment.total}
                      className="shrink-0 font-mono text-sm font-bold text-foreground"
                    />
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </section>

      {/* CONTROLES DE RANGO DE FECHAS Y BUSCADOR DE FOLIO */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border/80 shadow-xs xl:col-span-7">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarIcon className="size-4 text-brand" />
                <CardTitle className="font-display text-lg">Rango de fechas</CardTitle>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "today", label: "Hoy" },
                    { id: "yesterday", label: "Ayer" },
                    { id: "7d", label: "7 días" },
                    { id: "30d", label: "30 días" },
                    { id: "month", label: "Este mes" },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all active:scale-95",
                      activePreset === preset.id
                        ? "border-brand bg-brand text-brand-foreground shadow-xs"
                        : "border-border bg-background text-muted-foreground hover:border-brand/40 hover:text-foreground",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRangeSubmit} className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="from" className="text-xs text-muted-foreground">
                  Desde
                </Label>
                <Input
                  id="from"
                  name="from"
                  type="date"
                  key={`from-${range.from}`}
                  defaultValue={range.from}
                  required
                  className="h-9 w-36 text-xs"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="to" className="text-xs text-muted-foreground">
                  Hasta
                </Label>
                <Input
                  id="to"
                  name="to"
                  type="date"
                  key={`to-${range.to}`}
                  defaultValue={range.to}
                  required
                  className="h-9 w-36 text-xs"
                />
              </div>
              <Button type="submit" size="sm" variant="brand" className="h-9 font-semibold">
                Buscar
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-border/80 shadow-xs xl:col-span-5">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <TicketIcon className="size-4 text-brand" />
              <CardTitle className="font-display text-lg">Buscar ticket por folio</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Localiza cualquier recibo histórico sin importar el rango seleccionado.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleFolioSubmit} className="flex items-end gap-2.5">
              <div className="flex flex-1 flex-col gap-1.5">
                <Label htmlFor="folio" className="text-xs text-muted-foreground">
                  Folio
                </Label>
                <Input
                  id="folio"
                  name="folio"
                  placeholder="TCK-260731225310"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                variant="outline"
                disabled={folioMutation.isPending}
                className="h-9 border-brand/35 text-brand hover:bg-brand/10 font-semibold"
              >
                {folioMutation.isPending ? "Buscando…" : "Buscar"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* TABLA DE VENTAS + VISOR STICKY DE TICKET */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <Card className="border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-display text-lg">Ventas cobradas</CardTitle>
                <CardDescription className="text-xs">
                  Haz clic en cualquier fila para inspeccionar, imprimir o descargar su ticket.
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-56">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Filtrar orden, mesa, cajero..."
                  aria-label="Filtrar ventas en la página"
                  className="h-8 pl-8 pr-7 text-xs"
                />
                {tableSearch && (
                  <button
                    type="button"
                    onClick={() => setTableSearch("")}
                    aria-label="Limpiar filtro"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0 sm:px-4 sm:pb-4">
            <QueryState
              isLoading={salesQuery.isLoading}
              error={salesQuery.error}
              isEmpty={sales.length === 0}
              emptyMessage="No hay ventas en el rango seleccionado."
            >
              {filteredSales.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  Ninguna venta en esta página coincide con el filtro.
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Orden</TableHead>
                      <TableHead>Mesa</TableHead>
                      <TableHead>Cajero</TableHead>
                      <TableHead>Pago</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Fecha</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSales.map((sale) => {
                      const isSelected = selectedSale?.id === sale.id && !folioResult;
                      return (
                        <TableRow
                          key={sale.id}
                          onClick={() => handleSelectSale(sale)}
                          className={cn(
                            "cursor-pointer transition-colors",
                            isSelected
                              ? "bg-brand/10 hover:bg-brand/12"
                              : "hover:bg-muted/40",
                          )}
                        >
                          <TableCell className="font-mono text-xs font-bold text-brand">
                            {sale.orderFolio}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                              {sale.tableNumber !== null ? (
                                <>
                                  <ArmchairIcon className="size-3.5 text-muted-foreground" />
                                  Mesa {sale.tableNumber}
                                </>
                              ) : (
                                <>
                                  <ShoppingBagIcon className="size-3.5 text-muted-foreground" />
                                  Para llevar
                                </>
                              )}
                            </span>
                          </TableCell>
                          <TableCell>
                            {sale.cashierName ? (
                              <span className="inline-flex items-center gap-1.5 text-xs">
                                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand/12 font-display text-[10px] font-bold text-brand">
                                  {monogramOf(sale.cashierName)}
                                </span>
                                <span className="truncate max-w-[110px]">{sale.cashierName}</span>
                              </span>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusBadge kind="payment" status={sale.paymentMethod} />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex flex-col items-end">
                              <Money
                                amount={sale.total}
                                className="font-mono text-sm font-bold text-foreground"
                              />
                              {sale.tip > 0 && (
                                <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                                  +{formatCurrency(sale.tip)} prop.
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground whitespace-nowrap">
                            {formatShortDate(sale.createdAt)} · {formatShortTime(sale.createdAt)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}

              {salesPage && salesPage.totalPages > 1 && (
                <div className="mt-4 px-4 sm:px-0">
                  <PaginationBar
                    page={salesPage.page}
                    totalPages={salesPage.totalPages}
                    totalElements={salesPage.totalElements}
                    itemLabel="ventas"
                    onPageChange={setPage}
                    isFetching={salesQuery.isPlaceholderData}
                  />
                </div>
              )}
            </QueryState>
          </CardContent>
        </Card>

        <div className="lg:sticky lg:top-6">
          <SaleTicketPanel
            sale={selectedSale}
            folioResult={folioResult}
            onClear={() => {
              setSelectedSale(null);
              setFolioResult(null);
            }}
          />
        </div>
      </div>
    </ScreenShell>
  );
}

interface SaleTicketPanelProps {
  sale: SaleHistoryRow | null;
  folioResult: TicketResponse | null;
  onClear: () => void;
}

/**
 * Visor sticky del ticket seleccionado o buscado por folio.
 */
function SaleTicketPanel({ sale, folioResult, onClear }: SaleTicketPanelProps) {
  const ticketId = sale?.ticketId ?? null;

  const ticketQuery = useQuery({
    queryKey: queryKeys.tickets.detail(ticketId ?? ""),
    queryFn: () => api.get<TicketResponse>(endpoints.tickets.detail(ticketId as string)),
    enabled: Boolean(ticketId) && !folioResult,
  });

  if (folioResult) {
    return (
      <Card className="border-brand/35 bg-gradient-to-b from-brand/[0.06] via-card to-card shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="eyebrow text-brand">Búsqueda por folio</p>
              <CardTitle className="mt-0.5 font-display text-xl">Ticket encontrado</CardTitle>
            </div>
            <button
              type="button"
              onClick={onClear}
              aria-label="Cerrar ticket"
              className="flex size-7 items-center justify-center rounded-full border border-border bg-background text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
        </CardHeader>
        <CardContent>
          <TicketSummary ticket={folioResult} />
        </CardContent>
      </Card>
    );
  }

  if (!sale) {
    return (
      <Card className="border-dashed border-border/80 bg-muted/15 shadow-none">
        <CardContent className="flex flex-col items-center justify-center py-14 text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-brand/12 text-brand">
            <ReceiptIcon className="size-6" />
          </div>
          <p className="font-display text-lg font-semibold text-foreground">Visor de comprobante</p>
          <p className="mt-1 max-w-xs text-sm text-muted-foreground">
            Selecciona una venta de la lista para ver su ticket.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!ticketId) {
    return (
      <Card className="border-dashed border-border/80">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <ReceiptIcon className="mb-2 size-7 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">Esta venta no tiene un ticket asociado.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-brand/35 bg-gradient-to-b from-brand/[0.06] via-card to-card shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="eyebrow text-brand">
              {sale.orderFolio} ·{" "}
              {sale.tableNumber !== null ? `Mesa ${sale.tableNumber}` : "Para llevar"}
            </p>
            <CardTitle className="mt-0.5 font-display text-xl">Comprobante de venta</CardTitle>
          </div>
          <button
            type="button"
            onClick={onClear}
            aria-label="Cerrar ticket"
            className="flex size-7 items-center justify-center rounded-full border border-border bg-background text-muted-foreground hover:text-foreground"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      </CardHeader>
      <CardContent>
        <QueryState
          isLoading={ticketQuery.isLoading}
          error={ticketQuery.error}
          isEmpty={!ticketQuery.data}
          emptyMessage="No se encontró el ticket."
        >
          {ticketQuery.data && <TicketSummary ticket={ticketQuery.data} />}
        </QueryState>
      </CardContent>
    </Card>
  );
}
