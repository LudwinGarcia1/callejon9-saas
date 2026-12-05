"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  ClockIcon,
  DownloadIcon,
  MinusIcon,
  ReceiptIcon,
  SparklesIcon,
  TrendingUpIcon,
  TrophyIcon,
  WalletIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScreenShell } from "@/components/layout/screen-shell";
import { QueryState } from "@/components/shared/query-state";
import { AnalyticsInsights } from "@/components/charts/analytics-insights";
import { DailySalesChart, DailySalesTable } from "@/components/charts/daily-sales-chart";
import { HourlySalesChart } from "@/components/charts/hourly-sales-chart";
import { ParetoChart, ParetoTable } from "@/components/charts/pareto-chart";
import { PaymentMixChart, PaymentMixTable } from "@/components/charts/payment-mix-chart";
import {
  CategoryBreakdownList,
  TopProductsPodium,
} from "@/components/charts/top-products-panel";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatCurrency, formatIsoDate } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import {
  PAYMENT_METHOD_LABELS,
  type AnalyticsResponse,
  type AnalyticsSummary,
  type SalesByDayRow,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import styles from "./analytics.module.css";

type PresetId = "today" | "7d" | "14d" | "30d" | "month" | "custom";

/** Desplaza una fecha ISO (yyyy-MM-dd) en N dias sin depender de la zona horaria del navegador. */
function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function firstDayOfIsoMonth(isoDate: string): string {
  const [y, m] = isoDate.split("-");
  return `${y}-${m}-01`;
}

/** Construye un fallback seguro del resumen si una respuesta no incluyera `summary`. */
function resolveSummary(analytics: AnalyticsResponse): AnalyticsSummary {
  if (analytics.summary) {
    return analytics.summary;
  }
  const totalRevenue = analytics.salesByDay.reduce((sum, r) => sum + r.total, 0);
  const salesCount = analytics.salesByDay.reduce((sum, r) => sum + r.count, 0);
  const totalUnitsSold = analytics.topProducts.reduce((sum, r) => sum + r.quantity, 0);
  return {
    totalRevenue,
    previousRevenue: 0,
    revenueChangePercent: null,
    totalTips: 0,
    salesCount,
    previousSalesCount: 0,
    salesCountChangePercent: null,
    averageTicket: salesCount > 0 ? totalRevenue / salesCount : 0,
    previousAverageTicket: 0,
    averageTicketChangePercent: null,
    totalUnitsSold,
  };
}

/**
 * Centro de Analitica Ejecutiva del Restaurante:
 * KPIs con comparativa contra periodo anterior, inteligencia accionable,
 * evolucion de ventas (Area/Barras), mezcla de pagos (Donut), horas pico,
 * podio de productos, desglose por categorias y Pareto 80/20 (CRISP-DM).
 */
export function AnalyticsView() {
  const [range, setRange] = useState<{ from?: string; to?: string }>({});
  const [displayRange, setDisplayRange] = useState<{ from: string; to: string } | null>(null);
  const [serverToday, setServerToday] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<PresetId>("7d");

  const analyticsQuery = useQuery({
    queryKey: queryKeys.analytics.summary(range.from ?? "", range.to ?? ""),
    queryFn: () =>
      api.get<AnalyticsResponse>(endpoints.analytics.summary(), {
        from: range.from,
        to: range.to,
      }),
  });

  useEffect(() => {
    const days = analyticsQuery.data?.salesByDay;
    if (days && days.length > 0) {
      const lastDay = days[days.length - 1].day;
      if (serverToday === null) {
        setServerToday(lastDay);
      }
      if (displayRange === null) {
        setDisplayRange({ from: days[0].day, to: lastDay });
      }
    }
  }, [analyticsQuery.data, displayRange, serverToday]);

  function applyPreset(preset: Exclude<PresetId, "custom">) {
    const anchor = serverToday ?? displayRange?.to;
    setActivePreset(preset);
    if (!anchor) {
      setRange({});
      return;
    }

    let nextFrom = anchor;
    if (preset === "today") {
      nextFrom = anchor;
    } else if (preset === "7d") {
      nextFrom = shiftIsoDate(anchor, -6);
    } else if (preset === "14d") {
      nextFrom = shiftIsoDate(anchor, -13);
    } else if (preset === "30d") {
      nextFrom = shiftIsoDate(anchor, -29);
    } else if (preset === "month") {
      nextFrom = firstDayOfIsoMonth(anchor);
    }

    setRange({ from: nextFrom, to: anchor });
    setDisplayRange({ from: nextFrom, to: anchor });
  }

  function handleRangeSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const from = String(formData.get("from") || "");
    const to = String(formData.get("to") || "");
    setActivePreset("custom");
    setRange({ from: from || undefined, to: to || undefined });
    setDisplayRange({ from, to });
  }

  const analytics = analyticsQuery.data;
  const summary = useMemo(() => (analytics ? resolveSummary(analytics) : null), [analytics]);

  const peakHour = useMemo(() => {
    const hours = analytics?.salesByHour ?? [];
    const best = hours.reduce(
      (acc, r) => (r.total > acc.total ? r : acc),
      { hour: 0, total: 0, count: 0 },
    );
    return best.total > 0 ? best : null;
  }, [analytics?.salesByHour]);

  function handleExportCsv() {
    if (!analytics || !summary) return;
    const fromLabel = displayRange?.from ?? "inicio";
    const toLabel = displayRange?.to ?? "fin";
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;

    const lines: string[] = [
      ["Reporte de Analítica RestoHub", `${fromLabel} a ${toLabel}`].map(escape).join(","),
      "",
      ["RESUMEN EJECUTIVO", "VALOR"].map(escape).join(","),
      ["Ingresos Totales", summary.totalRevenue.toFixed(2)].map(escape).join(","),
      ["Propinas", summary.totalTips.toFixed(2)].map(escape).join(","),
      ["Cuentas Cerradas", summary.salesCount].map(escape).join(","),
      ["Ticket Promedio", summary.averageTicket.toFixed(2)].map(escape).join(","),
      ["Unidades Vendidas", summary.totalUnitsSold].map(escape).join(","),
      "",
      ["VENTAS POR DIA", "CUENTAS", "TOTAL"].map(escape).join(","),
      ...analytics.salesByDay.map((row) =>
        [row.day, row.count, row.total.toFixed(2)].map(escape).join(","),
      ),
      "",
      ["PARETO DE PRODUCTOS", "INGRESOS", "% PARTICIPACION", "% ACUMULADO"].map(escape).join(","),
      ...analytics.pareto.map((row) =>
        [
          row.productName,
          row.revenue.toFixed(2),
          `${row.revenueShare.toFixed(2)}%`,
          `${row.cumulativeShare.toFixed(2)}%`,
        ]
          .map(escape)
          .join(","),
      ),
      "",
      ["METODO DE PAGO", "PAGOS", "TOTAL", "% PARTICIPACION"].map(escape).join(","),
      ...analytics.paymentMix.map((row) =>
        [
          PAYMENT_METHOD_LABELS[row.method],
          row.count,
          row.total.toFixed(2),
          `${row.share.toFixed(2)}%`,
        ]
          .map(escape)
          .join(","),
      ),
    ];

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `analitica-restohub-${fromLabel}-${toLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success("Reporte CSV descargado correctamente.");
  }

  const PRESETS: { id: Exclude<PresetId, "custom">; label: string }[] = [
    { id: "today", label: "Hoy" },
    { id: "7d", label: "7 días" },
    { id: "14d", label: "14 días" },
    { id: "30d", label: "30 días" },
    { id: "month", label: "Este mes" },
  ];

  const daysCount = analytics?.salesByDay.length ?? 7;

  return (
    <ScreenShell
      title="Centro de Analítica"
      subtitle="Rendimiento comercial, horas pico, rentabilidad por categoría y Pareto 80/20."
      className={styles.scope}
      contentClassName="flex flex-col gap-6"
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          disabled={!analytics}
          className="gap-1.5 border-brand/30 text-brand hover:border-brand hover:bg-brand/10"
        >
          <DownloadIcon className="size-4" />
          Exportar CSV
        </Button>
      }
    >
      {/* BARRA DE FILTROS RAPIDOS Y RANGO PERSONALIZADO */}
      <Card className="border-border/80 bg-card/90 shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            {/* Presets de 1 clic */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <CalendarIcon className="size-3.5 text-brand" />
                <span className="text-xs font-semibold text-foreground">Periodo rápido</span>
                {displayRange && (
                  <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {formatIsoDate(displayRange.from)} → {formatIsoDate(displayRange.to)} ·{" "}
                    {daysCount} {daysCount === 1 ? "día" : "días"}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset.id)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all active:scale-95",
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

            {/* Rango personalizado */}
            <form onSubmit={handleRangeSubmit} className="flex flex-wrap items-end gap-2.5">
              <div className="flex flex-col gap-1">
                <Label htmlFor="from" className="text-[11px] text-muted-foreground">
                  Desde
                </Label>
                <Input
                  id="from"
                  name="from"
                  type="date"
                  className="h-9 w-36 text-xs"
                  key={`from-${displayRange?.from ?? "default"}`}
                  defaultValue={displayRange?.from}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="to" className="text-[11px] text-muted-foreground">
                  Hasta
                </Label>
                <Input
                  id="to"
                  name="to"
                  type="date"
                  className="h-9 w-36 text-xs"
                  key={`to-${displayRange?.to ?? "default"}`}
                  defaultValue={displayRange?.to}
                />
              </div>
              <Button type="submit" size="sm" className="h-9 bg-brand text-brand-foreground hover:bg-brand/90">
                Buscar
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>

      <QueryState isLoading={analyticsQuery.isLoading} error={analyticsQuery.error}>
        {analytics && summary && (
          <div className="flex flex-col gap-6">
            {/* FILA DE 4 TARJETAS KPI EJECUTIVAS */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* KPI 1: Ingresos Totales + Sparkline */}
              <KpiCard
                title="Ingresos totales"
                value={formatCurrency(summary.totalRevenue)}
                icon={WalletIcon}
                changePercent={summary.revenueChangePercent}
                comparisonLabel={
                  summary.previousRevenue > 0
                    ? `vs ${formatCurrency(summary.previousRevenue)} periodo ant.`
                    : `Propinas: ${formatCurrency(summary.totalTips)}`
                }
                accent
                sparkline={analytics.salesByDay}
                extra={
                  summary.totalTips > 0 && summary.previousRevenue > 0
                    ? `+ ${formatCurrency(summary.totalTips)} en propinas`
                    : undefined
                }
              />

              {/* KPI 2: Ticket Promedio */}
              <KpiCard
                title="Ticket promedio"
                value={formatCurrency(summary.averageTicket)}
                icon={TrendingUpIcon}
                changePercent={summary.averageTicketChangePercent}
                comparisonLabel={
                  summary.previousAverageTicket > 0
                    ? `vs ${formatCurrency(summary.previousAverageTicket)} periodo ant.`
                    : "Consumo medio por cuenta"
                }
              />

              {/* KPI 3: Cuentas Cerradas */}
              <KpiCard
                title="Cuentas cerradas"
                value={String(summary.salesCount)}
                icon={ReceiptIcon}
                changePercent={summary.salesCountChangePercent}
                comparisonLabel={
                  summary.salesCount > 0 && summary.totalUnitsSold > 0
                    ? `${(summary.totalUnitsSold / summary.salesCount).toFixed(1)} artículos / cuenta (${summary.totalUnitsSold} uds.)`
                    : "Órdenes cobradas y completadas"
                }
              />

              {/* KPI 4: Producto Estrella / Hora Pico */}
              <Card className="relative overflow-hidden border-border/80 bg-card shadow-xs transition-all hover:border-brand/40">
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Producto líder
                    </span>
                    <span className="flex size-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                      <TrophyIcon className="size-4" />
                    </span>
                  </div>

                  <div className="my-2">
                    {analytics.pareto.length > 0 ? (
                      <>
                        <p className="truncate font-display text-2xl font-bold leading-tight text-foreground">
                          {analytics.pareto[0].productName}
                        </p>
                        <p className="mt-1 font-mono text-xs font-semibold text-brand">
                          {formatCurrency(analytics.pareto[0].revenue)} ·{" "}
                          {analytics.pareto[0].revenueShare.toFixed(1)}% del total
                        </p>
                      </>
                    ) : (
                      <p className="font-display text-xl font-semibold text-muted-foreground">
                        Sin ventas aún
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                    <ClockIcon className="size-3.5 text-brand" />
                    {peakHour ? (
                      <span>
                        Hora pico:{" "}
                        <strong className="font-mono text-foreground">
                          {String(peakHour.hour).padStart(2, "0")}:00h
                        </strong>{" "}
                        ({formatCurrency(peakHour.total)})
                      </span>
                    ) : (
                      <span>Registra cobros para ver tu hora pico</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* INTELIGENCIA EJECUTIVA AUTOMATICA */}
            <AnalyticsInsights analytics={analytics} />

            {/* BENTO GRID PRINCIPAL: EVOLUCION DE VENTAS (8) + MEZCLA DE PAGOS DONUT (4) */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <div className="xl:col-span-8">
                <ChartCard
                  title="Evolución de ventas por día"
                  description="Tendencia diaria de ingresos cobrados con referencia de promedio y pico."
                  badge={`${daysCount} ${daysCount === 1 ? "día" : "días"}`}
                >
                  {(view) =>
                    view === "chart" ? (
                      <DailySalesChart data={analytics.salesByDay} />
                    ) : (
                      <DailySalesTable data={analytics.salesByDay} />
                    )
                  }
                </ChartCard>
              </div>

              <div className="xl:col-span-4">
                <ChartCard
                  title="Métodos de pago"
                  description="Distribución de ingresos por canal de cobro."
                >
                  {(view) =>
                    view === "chart" ? (
                      <PaymentMixChart data={analytics.paymentMix} />
                    ) : (
                      <PaymentMixTable data={analytics.paymentMix} />
                    )
                  }
                </ChartCard>
              </div>
            </div>

            {/* SEGUNDA FILA BENTO: RITMO POR HORA (6) + PODIO TOP 5 Y CATEGORIAS (6) */}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              <Card className="xl:col-span-6 border-border/80 shadow-xs">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="font-display text-lg">Ritmo por hora del día</CardTitle>
                      <CardDescription>
                        Detecta tus horas pico para optimizar personal en cocina y piso.
                      </CardDescription>
                    </div>
                    <span className="rounded-full bg-brand/10 px-2.5 py-1 text-[11px] font-semibold text-brand">
                      24h · Hora local
                    </span>
                  </div>
                </CardHeader>
                <CardContent>
                  <HourlySalesChart data={analytics.salesByHour ?? []} />
                </CardContent>
              </Card>

              <Card className="xl:col-span-6 border-border/80 shadow-xs">
                <CardHeader className="pb-3">
                  <CardTitle className="font-display text-lg">
                    Ranking de platillos y categorías
                  </CardTitle>
                  <CardDescription>
                    Los productos con más rotación y el peso de cada categoría del menú.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Tabs defaultValue="top">
                    <TabsList className="mb-4">
                      <TabsTrigger value="top">Top 5 Más Vendidos</TabsTrigger>
                      <TabsTrigger value="categories">Por Categoría</TabsTrigger>
                    </TabsList>
                    <TabsContent value="top">
                      <TopProductsPodium data={analytics.topProducts} />
                    </TabsContent>
                    <TabsContent value="categories">
                      <CategoryBreakdownList data={analytics.categoryBreakdown ?? []} />
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>
            </div>

            {/* TERCERA FILA FULL-WIDTH: PARETO 80/20 (CRISP-DM) */}
            <ChartCard
              title="Pareto de productos (Regla 80/20)"
              description="Clasificación ABC de rentabilidad: identifica los productos vitales que generan el 80% de tus ingresos."
              badge="CRISP-DM"
            >
              {(view) =>
                view === "chart" ? (
                  <ParetoChart data={analytics.pareto} />
                ) : (
                  <ParetoTable data={analytics.pareto} />
                )
              }
            </ChartCard>

            {/* CUARTA FILA: RENTABILIDAD Y UTILIDAD REAL POR PLATILLO (RECETAS / ESCANDALLO) */}
            {analytics.profitability && analytics.profitability.length > 0 && (
              <Card className="border-border/80 shadow-xs">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <WalletIcon className="size-4 text-emerald-500" />
                        Rentabilidad y Utilidad Real por Platillo (Recetas)
                      </CardTitle>
                      <CardDescription>
                        Cálculo basado en el costo unitario de los insumos ligados en cada receta.
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="font-mono text-xs">
                      {analytics.profitability.length} con receta
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                          <th className="py-2 pr-3">Platillo</th>
                          <th className="py-2 px-2 text-right">Vendidos</th>
                          <th className="py-2 px-2 text-right">Ingreso</th>
                          <th className="py-2 px-2 text-right">Costo Insumos</th>
                          <th className="py-2 px-2 text-right">Utilidad Bruta</th>
                          <th className="py-2 pl-2 text-right">Margen</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {analytics.profitability.map((row) => (
                          <tr key={row.productName} className="hover:bg-muted/20">
                            <td className="py-2.5 pr-3 font-semibold text-foreground">{row.productName}</td>
                            <td className="py-2.5 px-2 text-right font-mono">{row.unitsSold}</td>
                            <td className="py-2.5 px-2 text-right font-mono">
                              {formatCurrency(row.revenue)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono text-muted-foreground">
                              {formatCurrency(row.estimatedCost)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(row.grossProfit)}
                            </td>
                            <td className="py-2.5 pl-2 text-right">
                              <span
                                className={cn(
                                  "inline-flex rounded-full px-2 py-0.5 font-mono text-[11px] font-bold",
                                  row.marginPercent >= 60
                                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                    : row.marginPercent >= 35
                                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                    : "bg-rose-500/15 text-rose-600 dark:text-rose-400",
                                )}
                              >
                                {row.marginPercent.toFixed(1)}%
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </QueryState>
    </ScreenShell>
  );
}

interface KpiCardProps {
  title: string;
  value: string;
  icon: typeof WalletIcon;
  changePercent: number | null;
  comparisonLabel: string;
  accent?: boolean;
  sparkline?: SalesByDayRow[];
  extra?: string;
}

function KpiCard({
  title,
  value,
  icon: Icon,
  changePercent,
  comparisonLabel,
  accent,
  sparkline,
  extra,
}: KpiCardProps) {
  const isPositive = changePercent !== null && changePercent > 0;
  const isNegative = changePercent !== null && changePercent < 0;

  return (
    <Card
      className={cn(
        "relative overflow-hidden border-border/80 shadow-xs transition-all hover:border-brand/40",
        accent && "border-brand/30 bg-gradient-to-br from-brand/10 via-card to-card",
      )}
    >
      <CardContent className="flex h-full flex-col justify-between p-5">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
          </span>
          <span
            className={cn(
              "flex size-8 items-center justify-center rounded-xl",
              accent ? "bg-brand text-brand-foreground shadow-xs" : "bg-brand/12 text-brand",
            )}
          >
            <Icon className="size-4" />
          </span>
        </div>

        <div className="my-2 flex items-end justify-between gap-2">
          <p className="font-display text-3xl font-bold leading-none tracking-tight text-foreground">
            {value}
          </p>
          {sparkline && sparkline.length > 1 && <MiniSparkline data={sparkline} />}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border/60 pt-2.5 text-[11px]">
          {changePercent !== null ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold",
                isPositive
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : isNegative
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {isPositive ? (
                <ArrowUpRightIcon className="size-3" />
              ) : isNegative ? (
                <ArrowDownRightIcon className="size-3" />
              ) : (
                <MinusIcon className="size-3" />
              )}
              {isPositive ? "+" : ""}
              {changePercent.toFixed(1)}%
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <SparklesIcon className="size-3 text-brand" />
            </span>
          )}
          <span className="truncate text-muted-foreground">{comparisonLabel}</span>
        </div>
        {extra && <p className="mt-1 text-[10px] font-medium text-brand">{extra}</p>}
      </CardContent>
    </Card>
  );
}

/** Micro grafica de tendencia integrada en la tarjeta de ingresos. */
function MiniSparkline({ data }: { data: SalesByDayRow[] }) {
  const max = Math.max(...data.map((d) => d.total), 1);
  const w = 72;
  const h = 28;
  const step = w / Math.max(1, data.length - 1);
  const pts = data
    .map((d, i) => `${(i * step).toFixed(1)},${(h - 3 - (d.total / max) * (h - 6)).toFixed(1)}`)
    .join(" ");

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible" aria-hidden>
      <polyline
        fill="none"
        stroke="var(--series-1)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

interface ChartCardProps {
  title: string;
  description: string;
  badge?: string;
  children: (view: "chart" | "table") => ReactNode;
}

/** Tarjeta comun para las visualizaciones principales con alternador Grafica/Tabla. */
function ChartCard({ title, description, badge, children }: ChartCardProps) {
  return (
    <Card className="h-full border-border/80 shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="font-display text-lg">{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>
          {badge && (
            <span className="rounded-full border border-brand/25 bg-brand/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand">
              {badge}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="chart">
          <TabsList className="mb-4">
            <TabsTrigger value="chart">Gráfica</TabsTrigger>
            <TabsTrigger value="table">Tabla</TabsTrigger>
          </TabsList>
          <TabsContent value="chart">{children("chart")}</TabsContent>
          <TabsContent value="table">{children("table")}</TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
