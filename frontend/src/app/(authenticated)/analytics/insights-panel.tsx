"use client";

import { useQuery } from "@tanstack/react-query";
import { Lightbulb, TrendingUp, TriangleAlert } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ChartEmpty } from "@/components/charts/chart-empty";
import { RankedBarChart } from "@/components/charts/ranked-bar-chart";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import type { AnalyticsInsights } from "@/lib/types";

const dayLabel = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

/**
 * Pronostico de la proxima semana y alertas. Se calcula en el servidor con las
 * ventas y los tiempos de cocina del propio restaurante; nada sale a terceros.
 * Discreto a proposito: sin ventanas emergentes ni notificaciones; solo una
 * tarjeta que se lee cuando se abre la analitica.
 */
export function InsightsPanel() {
  const insightsQuery = useQuery({
    queryKey: queryKeys.analytics.insights(),
    queryFn: () => api.get<AnalyticsInsights>(endpoints.analytics.insights()),
    staleTime: 5 * 60_000,
  });

  const insights = insightsQuery.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Para esta semana</CardTitle>
        <CardDescription>
          Pronóstico y alertas calculados con el historial de tu restaurante, en nuestro servidor. Tus datos no se
          comparten con terceros.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {insightsQuery.isLoading ? (
          <>
            <Skeleton className="h-56 w-full" />
            <Skeleton className="h-56 w-full" />
          </>
        ) : insightsQuery.isError || !insights ? (
          <p className="text-sm text-muted-foreground lg:col-span-2">No se pudo calcular el pronóstico ahora.</p>
        ) : (
          <>
            <section aria-labelledby="pronostico" className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 id="pronostico" className="text-sm font-medium">
                  Ventas esperadas por día
                </h3>
                {insights.forecast.available && (
                  <p className="text-xs text-muted-foreground">
                    ~{Math.round(insights.forecast.expectedWeekTotal)} en los próximos 7 días
                  </p>
                )}
              </div>
              {insights.forecast.available ? (
                <>
                  <RankedBarChart
                    ariaLabel="Ventas esperadas en cada uno de los proximos 7 dias"
                    formatValue={(value) => String(Math.round(value))}
                    rows={insights.forecast.days.map((day) => ({
                      key: day.date,
                      label: (
                        <span className="capitalize">
                          {day.weekday} <span className="text-muted-foreground">{dayLabel.format(new Date(`${day.date}T00:00:00Z`))}</span>
                        </span>
                      ),
                      value: day.expected,
                      valueLabel: `~${Math.round(day.expected)} · ${day.low}–${day.high}`,
                    }))}
                  />
                  <p className="text-xs text-muted-foreground">
                    Promedio del mismo día en las últimas 4 semanas, con más peso en la más reciente. A la derecha, el
                    rango observado.
                  </p>
                </>
              ) : (
                <ChartEmpty message={insights.forecast.reason ?? "Aún no hay suficiente historial."} />
              )}

              {insights.peakHours.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium">Horas con más ventas</h3>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {insights.peakHours.map((peak) => (
                      <li key={peak.hour} className="rounded-md border px-2.5 py-1 text-xs">
                        <span className="font-mono">{formatHour(peak.hour)}</span>
                        <span className="text-muted-foreground"> · ~{peak.averageSales} ventas por día</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {insights.atypicalDays > 0 && (
              <p className="text-xs text-muted-foreground lg:col-span-2 lg:row-start-2">
                {insights.atypicalDays === 1
                  ? "Se dejó fuera 1 día atípico"
                  : `Se dejaron fuera ${insights.atypicalDays} días atípicos`}{" "}
                (más de 3 veces las ventas normales) para que un evento aislado no distorsione el pronóstico, las
                horas pico ni las tendencias.
              </p>
            )}

            <section aria-labelledby="alertas" className="flex min-w-0 flex-col gap-3">
              <h3 id="alertas" className="text-sm font-medium">
                Lo que conviene revisar
              </h3>
              {insights.alerts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nada fuera de lo normal. Las alertas aparecen solo cuando hay datos suficientes para afirmarlas.
                </p>
              ) : (
                <ul className="flex flex-col divide-y">
                  {insights.alerts.map((alert) => (
                    <li key={alert.title} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                      <AlertIcon severity={alert.severity} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{alert.title}</p>
                        <p className="mt-0.5 text-sm text-muted-foreground">{alert.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function AlertIcon({ severity }: { severity: AnalyticsInsights["alerts"][number]["severity"] }) {
  const className = "mt-0.5 size-4 shrink-0";
  if (severity === "WARNING") {
    return <TriangleAlert className={`${className} text-amber-600 dark:text-amber-400`} aria-label="Atención" />;
  }
  if (severity === "GOOD") {
    return <TrendingUp className={`${className} text-emerald-600 dark:text-emerald-400`} aria-label="Buena noticia" />;
  }
  return <Lightbulb className={`${className} text-sky-600 dark:text-sky-400`} aria-label="Sugerencia" />;
}
