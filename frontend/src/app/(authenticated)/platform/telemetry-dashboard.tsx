"use client";

import { useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, CircleMinus, ExternalLink, TriangleAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LineSeriesChart } from "@/components/charts/line-series-chart";
import { RankedBarChart } from "@/components/charts/ranked-bar-chart";
import { StackedBarChart } from "@/components/charts/stacked-bar-chart";
import { ChartEmpty } from "@/components/charts/chart-empty";
import { QueryState } from "@/components/shared/query-state";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import {
  METRIC_LABELS,
  buildInsights,
  conversionStatus,
  formatCount,
  formatMs,
  formatPercent,
  issuesStatus,
  latencyStatus,
  logSeverityLabel,
  successRateStatus,
  summarizeLogMessage,
  telemetryTimeFormatter,
  type TelemetryStatus,
} from "@/lib/telemetry";
import type { TelemetryEnvironment, TelemetryPeriod, TelemetryReport } from "@/lib/types";
import { cn } from "@/lib/utils";
import styles from "./telemetry.module.css";

const PERIODS: { value: TelemetryPeriod; label: string }[] = [
  { value: "24h", label: "24 h" },
  { value: "7d", label: "7 días" },
  { value: "30d", label: "30 días" },
];

const ENVIRONMENTS: { value: TelemetryEnvironment; label: string }[] = [
  { value: "production", label: "Producción" },
  { value: "all", label: "Todos los entornos" },
];

/** Cada cuanto se vuelve a pedir el reporte; el backend lo guarda 60 s. */
const REFRESH_MS = 60_000;

/**
 * Tablero de telemetria de la plataforma con los tres pilares: metricas de
 * negocio, trazas (latencia y trafico) y logs, mas los issues abiertos.
 *
 * Cada bloque responde una pregunta de decision -- cumplimos el SLA, donde se
 * pierden comandas, que ruta optimizar, que errores atender -- y arriba se
 * resumen los hallazgos con la accion sugerida.
 */
export function TelemetryDashboard() {
  const [period, setPeriod] = useState<TelemetryPeriod>("24h");
  const [environment, setEnvironment] = useState<TelemetryEnvironment>("production");

  const telemetryQuery = useQuery({
    queryKey: queryKeys.platform.telemetry(period, environment),
    queryFn: () =>
      api.get<TelemetryReport>(endpoints.platform.telemetry(), { period, environment }),
    refetchInterval: REFRESH_MS,
    // Al cambiar de periodo o entorno se queda el reporte anterior en pantalla
    // (~1 s) en vez de volver al esqueleto; el indicador de abajo avisa que se actualiza.
    placeholderData: keepPreviousData,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 503) && failureCount < 2,
  });

  const notConfigured = telemetryQuery.error instanceof ApiError && telemetryQuery.error.status === 503;
  const report = telemetryQuery.data;

  return (
    <div className={cn(styles.scope, "flex flex-col gap-6")}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <SegmentedControl label="Periodo" options={PERIODS} value={period} onChange={setPeriod} />
        <SegmentedControl
          label="Entorno"
          options={ENVIRONMENTS}
          value={environment}
          onChange={setEnvironment}
        />
        {report && (
          <p className="text-xs text-muted-foreground sm:ml-auto" aria-live="polite">
            {telemetryQuery.isPlaceholderData ? "Actualizando… · " : ""}
            Actualizado{" "}
            {new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit" }).format(
              new Date(report.generatedAt),
            )}{" "}
            ·{" "}
            <a
              href={report.sentryUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 underline underline-offset-2"
            >
              Abrir en Sentry <ExternalLink className="size-3" aria-hidden />
            </a>
          </p>
        )}
      </div>

      {notConfigured ? (
        <div className="rounded-md border px-3.5 py-3">
          <p className="eyebrow">Sin configurar</p>
          <p className="mt-1 text-sm text-muted-foreground">
            La API no tiene el token de lectura de Sentry. Configura <code>SENTRY_API_TOKEN</code> con un
            token de organización de solo lectura (org:read, project:read, event:read) y reinicia la API.
          </p>
        </div>
      ) : (
        <QueryState
          isLoading={telemetryQuery.isLoading}
          error={telemetryQuery.error}
          skeleton={<DashboardSkeleton />}
        >
          {report && <DashboardBody report={report} />}
        </QueryState>
      )}
    </div>
  );
}

function DashboardBody({ report }: { report: TelemetryReport }) {
  const formatTime = telemetryTimeFormatter(report.period);
  const { summary, slo, metrics, traces, logs } = report;
  const insights = buildInsights(report);
  const totals = metrics.totals;
  const opened = totals.orders_opened ?? 0;

  return (
    <div className="flex flex-col gap-8">
      {/* Indicadores clave contra el SLA */}
      <section aria-label="Indicadores clave" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label="Peticiones sin 5xx · API"
          value={summary.apiSuccessRate === null ? "—" : formatPercent(summary.apiSuccessRate)}
          status={successRateStatus(report)}
          detail={
            summary.apiRequests === 0
              ? "Sin tráfico en el periodo"
              : `${formatCount(summary.apiServerErrors)} errores en ${formatCount(summary.apiRequests)} peticiones · SLO ${formatPercent(slo.successRatePercent)}`
          }
        />
        <KpiTile
          label="Peor p95 en rutas críticas"
          value={summary.worstCriticalP95Ms === null ? "—" : formatMs(summary.worstCriticalP95Ms)}
          status={latencyStatus(report)}
          detail={summary.worstCriticalRoute ?? `Objetivo < ${formatMs(slo.criticalLatencyP95Ms)}`}
        />
        <KpiTile
          label="Comandas cobradas"
          value={summary.checkoutConversion === null ? "—" : formatPercent(summary.checkoutConversion)}
          status={conversionStatus(report)}
          detail={
            opened === 0
              ? "Sin comandas en el periodo"
              : `${formatCount(totals.checkouts_completed ?? 0)} de ${formatCount(opened)} abiertas`
          }
        />
        <KpiTile
          label="Issues sin resolver"
          value={`${formatCount(summary.unresolvedIssues)}${summary.unresolvedIssuesCapped ? "+" : ""}`}
          status={issuesStatus(report)}
          detail="Errores agrupados en Sentry con actividad en el periodo"
        />
      </section>

      {/* Hallazgos y acciones */}
      <Card>
        <CardHeader>
          <CardDescription className="eyebrow">Para decidir</CardDescription>
          <CardTitle>Hallazgos y acción sugerida</CardTitle>
        </CardHeader>
        <CardContent>
          {insights.length === 0 ? (
            <ChartEmpty message="Sin tráfico suficiente en el periodo para emitir hallazgos." />
          ) : (
            <ul className="flex flex-col divide-y">
              {insights.map((insight) => (
                <li key={insight.finding} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                  <StatusIcon status={insight.status} />
                  <div className="min-w-0">
                    <p className="text-sm" style={{ color: "var(--ink-primary)" }}>
                      {insight.finding}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{insight.action}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Pilar 1: metricas */}
      <PillarSection
        eyebrow="Pilar 1 · Métricas"
        title="Operación de los restaurantes"
        description="Conteos de negocio sin montos ni restaurante: muestran dónde se pierde el flujo de una comanda."
      >
        <ChartCard
          title="Embudo de comandas"
          question="¿En qué etapa se quedan las comandas?"
        >
          <RankedBarChart
            ariaLabel="Embudo de comandas: abiertas, enviadas a cocina y cobradas"
            formatValue={formatCount}
            emptyMessage="Sin comandas en el periodo."
            rows={[
              ["orders_opened", "Abiertas"],
              ["orders_sent_to_kitchen", "Enviadas a cocina"],
              ["checkouts_completed", "Cobradas"],
            ].map(([key, label]) => {
              const value = totals[key] ?? 0;
              return {
                key,
                label,
                value,
                valueLabel:
                  key === "orders_opened" || opened === 0
                    ? formatCount(value)
                    : `${formatCount(value)} · ${formatPercent((100 * value) / opened)}`,
              };
            })}
          />
        </ChartCard>
        <ChartCard title="Comandas y cobros en el tiempo" question="¿Cuándo hay más demanda?">
          <LineSeriesChart
            ariaLabel="Comandas abiertas y cobradas por intervalo"
            points={metrics.series.map((point) => ({
              timestamp: point.timestamp,
              values: { opened: point.ordersOpened, checkouts: point.checkoutsCompleted },
            }))}
            series={[
              { key: "opened", label: "Abiertas", colorVar: "--series-1" },
              { key: "checkouts", label: "Cobradas", colorVar: "--series-2" },
            ]}
            formatValue={formatCount}
            formatTime={formatTime}
            emptyMessage="Sin comandas en el periodo."
          />
        </ChartCard>
        <ChartCard
          title="Señales de riesgo"
          question="¿Hay problemas de acceso o de conexión en los dispositivos?"
          className="lg:col-span-2"
        >
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-5">
            {[
              "login_failures",
              "session_refresh_failures",
              "offline_orders_queued",
              "offline_orders_sent",
              "orders_rejected",
            ].map((key) => (
              <div key={key}>
                <dt className="text-xs text-muted-foreground">{METRIC_LABELS[key]}</dt>
                <dd className="font-display text-[28px] leading-tight tabular-nums">
                  {formatCount(totals[key] ?? 0)}
                </dd>
              </div>
            ))}
          </dl>
        </ChartCard>
      </PillarSection>

      {/* Pilar 2: trazas */}
      <PillarSection
        eyebrow="Pilar 2 · Trazas"
        title="Desempeño de punta a punta"
        description="Cada petición se sigue desde el navegador o la app hasta la base de datos. El p95 es lo que vive el 5 % más lento de los usuarios."
      >
        <ChartCard title="p95 de la API" question="¿Nos degradamos a alguna hora?">
          <LineSeriesChart
            ariaLabel="Percentil 95 de duracion de las peticiones a la API por intervalo"
            points={traces.series.map((point) => ({
              timestamp: point.timestamp,
              values: { p95: point.p95Ms },
            }))}
            series={[{ key: "p95", label: "p95", colorVar: "--series-1" }]}
            threshold={{ value: slo.criticalLatencyP95Ms, label: `SLO ${formatMs(slo.criticalLatencyP95Ms)}` }}
            formatValue={formatMs}
            formatTime={formatTime}
            emptyMessage="Sin trazas de la API en el periodo."
          />
        </ChartCard>
        <ChartCard title="Peticiones a la API" question="¿Cuánta carga recibe y cuándo?">
          <StackedBarChart
            ariaLabel="Peticiones a la API por intervalo"
            points={traces.series.map((point) => ({
              timestamp: point.timestamp,
              values: { requests: point.requests },
            }))}
            series={[{ key: "requests", label: "Peticiones", colorVar: "--series-1" }]}
            formatValue={formatCount}
            formatTime={formatTime}
            emptyMessage="Sin trazas de la API en el periodo."
          />
        </ChartCard>
        <ChartCard
          title="Latencia p95 por ruta"
          question="¿Qué ruta conviene optimizar primero?"
          className="lg:col-span-2"
        >
          <RankedBarChart
            ariaLabel="Percentil 95 de duracion por ruta, con el objetivo del SLA"
            formatValue={formatMs}
            threshold={{ value: slo.criticalLatencyP95Ms, label: `SLO ${formatMs(slo.criticalLatencyP95Ms)}` }}
            emptyMessage="Sin trazas en el periodo."
            rows={[...traces.endpoints]
              .sort((left, right) => right.p95Ms - left.p95Ms)
              .map((endpoint) => ({
                key: `${endpoint.component}-${endpoint.name}`,
                label: (
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 text-muted-foreground">{endpoint.component}</span>
                    <span className="truncate font-mono text-[11px]">{endpoint.name}</span>
                    {endpoint.critical && (
                      <Badge variant="outline" className="h-5 px-1.5">
                        Crítica
                      </Badge>
                    )}
                  </span>
                ),
                value: endpoint.p95Ms,
                valueLabel: `${formatMs(endpoint.p95Ms)} · ${formatCount(endpoint.count)}`,
                colorVar:
                  endpoint.critical && endpoint.p95Ms > slo.criticalLatencyP95Ms
                    ? "--status-critical"
                    : "--series-1",
              }))}
          />
          <p className="mt-3 text-xs text-muted-foreground">
            A la derecha: p95 · número de trazas. Las rutas críticas que superan el objetivo se marcan en rojo.
          </p>
        </ChartCard>
      </PillarSection>

      {/* Pilar 3: logs */}
      <PillarSection
        eyebrow="Pilar 3 · Logs"
        title="Qué dice el sistema"
        description="Logs de la API, la web y las apps, ligados a su traza y con correos y tokens tachados."
      >
        <ChartCard title="Logs por severidad" question="¿Crecen las advertencias o los errores?">
          <LogTotals series={logs.series} />
          <StackedBarChart
            ariaLabel="Logs por severidad e intervalo"
            points={logs.series.map((point) => ({
              timestamp: point.timestamp,
              values: { info: point.info, warn: point.warn, error: point.error },
            }))}
            series={[
              { key: "info", label: "Info", colorVar: "--series-1" },
              { key: "warn", label: "Advertencia", colorVar: "--status-warning" },
              { key: "error", label: "Error", colorVar: "--status-critical" },
            ]}
            formatValue={formatCount}
            formatTime={formatTime}
            emptyMessage="Sin logs en el periodo."
            showLegend={false}
          />
        </ChartCard>
        <ChartCard title="Advertencias y errores más frecuentes" question="¿Qué mensaje se repite más?">
          {logs.topMessages.length === 0 ? (
            <AllClear message="Sin advertencias ni errores en el periodo." />
          ) : (
            <ul className="flex flex-col divide-y">
              {logs.topMessages.map((row) => {
                const { summary, detail } = summarizeLogMessage(row.message);
                const isError = row.severity === "error" || row.severity === "fatal";
                return (
                  <li
                    key={`${row.component}-${row.severity}-${row.message}`}
                    className="flex gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <StatusIcon status={isError ? "critical" : "warning"} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm break-words" style={{ color: "var(--ink-primary)" }}>
                        {summary}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {logSeverityLabel(row.severity)} · {row.component}
                      </p>
                      {detail && (
                        <details className="mt-1.5 text-xs">
                          <summary className="cursor-pointer text-muted-foreground underline-offset-2 hover:underline">
                            Ver mensaje completo
                          </summary>
                          <pre className="mt-1.5 max-h-40 overflow-auto rounded-md bg-muted p-2 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap">
                            {detail}
                          </pre>
                        </details>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-display text-[22px] leading-none tabular-nums">{formatCount(row.count)}</p>
                      <p className="text-[11px] text-muted-foreground">{row.count === 1 ? "vez" : "veces"}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </ChartCard>
        <ChartCard
          title="Issues sin resolver"
          question="¿Qué error atender primero? Ordenados por frecuencia."
          className="lg:col-span-2"
        >
          {report.issues.length === 0 ? (
            <AllClear message="No hay issues abiertos con actividad en el periodo." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Issue</TableHead>
                  <TableHead>Origen</TableHead>
                  <TableHead>Nivel</TableHead>
                  <TableHead className="text-right">Eventos</TableHead>
                  <TableHead className="text-right">Último</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.issues.map((issue) => (
                  <TableRow key={issue.shortId}>
                    <TableCell className="max-w-[360px] whitespace-normal">
                      {issue.url ? (
                        <a
                          href={issue.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono text-[12px] underline underline-offset-2"
                        >
                          {issue.shortId}
                        </a>
                      ) : (
                        <span className="font-mono text-[12px]">{issue.shortId}</span>
                      )}
                      <p className="text-[13px] break-words text-muted-foreground">{issue.title}</p>
                    </TableCell>
                    <TableCell className="text-[13px]">{issue.component}</TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1.5 text-[13px]">
                        <StatusIcon status={issue.level === "fatal" ? "critical" : "warning"} />
                        {issue.level}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono text-[13px] tabular-nums">
                      {formatCount(issue.count)}
                    </TableCell>
                    <TableCell className="text-right text-[13px] text-muted-foreground">
                      {issue.lastSeen
                        ? new Intl.DateTimeFormat("es-MX", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          }).format(new Date(issue.lastSeen))
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </ChartCard>
      </PillarSection>
    </div>
  );
}

// --- Piezas -------------------------------------------------------------

const STATUS_TEXT: Record<TelemetryStatus, string> = {
  good: "Cumple",
  warning: "Atención",
  critical: "Fuera de objetivo",
  idle: "Sin tráfico",
};

/** Estado vacio cuando no tener datos es la buena noticia: una linea, no un bloque. */
function AllClear({ message }: { message: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <StatusIcon status="good" />
      {message}
    </p>
  );
}

/** Totales del periodo por severidad, para no tener que sumar barras a ojo. */
function LogTotals({ series }: { series: TelemetryReport["logs"]["series"] }) {
  const totals = series.reduce(
    (sum, point) => ({ info: sum.info + point.info, warn: sum.warn + point.warn, error: sum.error + point.error }),
    { info: 0, warn: 0, error: 0 },
  );
  if (totals.info + totals.warn + totals.error === 0) {
    return null;
  }
  const items = [
    { label: "Info", value: totals.info, colorVar: "--series-1" },
    { label: "Advertencias", value: totals.warn, colorVar: "--status-warning" },
    { label: "Errores", value: totals.error, colorVar: "--status-critical" },
  ];
  return (
    <dl className="mb-4 grid grid-cols-3 gap-3">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              aria-hidden
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: `var(${item.colorVar})` }}
            />
            {item.label}
          </dt>
          <dd className="font-display text-[26px] leading-tight tabular-nums">{formatCount(item.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function StatusIcon({ status }: { status: TelemetryStatus }) {
  const props = { className: "mt-0.5 size-4 shrink-0", "aria-hidden": true } as const;
  switch (status) {
    case "good":
      return <CircleCheck {...props} style={{ color: "var(--status-good)" }} />;
    case "warning":
      return <TriangleAlert {...props} style={{ color: "var(--status-warning)" }} />;
    case "critical":
      return <CircleAlert {...props} style={{ color: "var(--status-critical)" }} />;
    default:
      return <CircleMinus {...props} style={{ color: "var(--ink-muted)" }} />;
  }
}

function KpiTile({
  label,
  value,
  status,
  detail,
}: {
  label: string;
  value: string;
  status: TelemetryStatus;
  detail: string;
}) {
  return (
    <Card className="gap-2 py-4">
      <CardContent className="flex flex-col gap-1.5 px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-display text-[34px] leading-none tabular-nums">{value}</p>
        <p className="flex items-center gap-1.5 text-xs" style={{ color: "var(--ink-secondary)" }}>
          <StatusIcon status={status} />
          <span className="font-medium">{STATUS_TEXT[status]}</span>
        </p>
        <p className="truncate text-xs text-muted-foreground" title={detail}>
          {detail}
        </p>
      </CardContent>
    </Card>
  );
}

function PillarSection({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="font-display text-[24px] leading-tight">{title}</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{children}</div>
    </section>
  );
}

function ChartCard({
  title,
  question,
  className,
  children,
}: {
  title: string;
  question: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{question}</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0">{children}</CardContent>
    </Card>
  );
}

function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      {options.map((option) => (
        <Button
          key={option.value}
          type="button"
          size="sm"
          variant={option.value === value ? "default" : "outline"}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-32 w-full" />
        ))}
      </div>
      <Skeleton className="h-40 w-full" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    </div>
  );
}
