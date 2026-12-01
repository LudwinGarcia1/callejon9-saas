"use client";

import { useId, useState } from "react";
import { AreaChartIcon, BarChart3Icon, CrownIcon } from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ChartEmpty } from "./chart-empty";
import { ChartTooltip } from "./chart-tooltip";
import { formatCurrency, formatIsoDate } from "@/lib/format";
import type { SalesByDayRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const VB_WIDTH = 720;
const VB_HEIGHT = 290;
const MARGIN = { top: 28, right: 20, bottom: 44, left: 68 };
const PLOT_WIDTH = VB_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = VB_HEIGHT - MARGIN.top - MARGIN.bottom;

interface DailySalesChartProps {
  data: SalesByDayRow[];
}

function hasNoSales(data: SalesByDayRow[]): boolean {
  return data.length === 0 || data.every((row) => row.count === 0);
}

/** Construye una curva suave (Catmull-Rom a Bezier cubica) que nunca cae bajo la linea base. */
function buildSmoothPath(points: { x: number; y: number }[], maxY: number): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M${points[0].x},${points[0].y}`;
  const clampY = (y: number) => Math.min(maxY, Math.max(MARGIN.top, y));
  let d = `M${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/** Ventas por dia con modo Area (curva degradada) o Barras, linea de promedio y marcador de pico. */
export function DailySalesChart({ data }: DailySalesChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const [mode, setMode] = useState<"area" | "bars">("area");
  const gradId = useId().replace(/:/g, "");

  if (hasNoSales(data)) {
    return <ChartEmpty />;
  }

  const maxTotal = Math.max(...data.map((row) => row.total), 0);
  const scaleMax = maxTotal * 1.15 || 1;
  const totalSum = data.reduce((acc, row) => acc + row.total, 0);
  const avgDaily = data.length > 0 ? totalSum / data.length : 0;

  const plotBottom = MARGIN.top + PLOT_HEIGHT;
  const slot = PLOT_WIDTH / data.length;
  const barWidth = Math.min(slot * 0.56, 46);
  const yFor = (value: number) => MARGIN.top + PLOT_HEIGHT - (value / scaleMax) * PLOT_HEIGHT;
  const maxIndex = data.reduce((best, row, i) => (row.total > data[best].total ? i : best), 0);

  const points = data.map((row, i) => ({
    x: MARGIN.left + slot * i + slot / 2,
    y: yFor(row.total),
  }));

  const linePath = buildSmoothPath(points, plotBottom);
  const areaPath =
    points.length > 0
      ? `${linePath} L${points[points.length - 1].x.toFixed(1)},${plotBottom} L${points[0].x.toFixed(1)},${plotBottom} Z`
      : "";

  // Evitar traslape de etiquetas X cuando hay muchos dias (ej. 30 dias)
  const labelEvery = data.length > 16 ? Math.ceil(data.length / 8) : data.length > 10 ? 2 : 1;

  return (
    <div className="flex flex-col gap-3">
      {/* Barra superior compacta: Promedio + conmutador Area/Barras */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-amber-500" />
            Promedio diario:{" "}
            <strong className="font-mono text-foreground">{formatCurrency(avgDaily)}</strong>
          </span>
          {data[maxIndex]?.total > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-semibold text-brand">
              <CrownIcon className="size-3" />
              Pico: {formatIsoDate(data[maxIndex].day)} ({formatCurrency(data[maxIndex].total)})
            </span>
          )}
        </div>

        <div className="inline-flex rounded-lg border border-border/80 bg-muted/40 p-0.5">
          <button
            type="button"
            onClick={() => setMode("area")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-all",
              mode === "area"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <AreaChartIcon className="size-3.5" />
            Área
          </button>
          <button
            type="button"
            onClick={() => setMode("bars")}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-all",
              mode === "bars"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <BarChart3Icon className="size-3.5" />
            Barras
          </button>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
          className="w-full overflow-visible"
          role="img"
          aria-label="Ventas por dia"
        >
          <defs>
            <linearGradient id={`area-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--series-1)" stopOpacity="0.38" />
              <stop offset="85%" stopColor="var(--series-1)" stopOpacity="0.04" />
              <stop offset="100%" stopColor="var(--series-1)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`bar-grad-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--series-1)" stopOpacity="1" />
              <stop offset="100%" stopColor="var(--series-1)" stopOpacity="0.58" />
            </linearGradient>
          </defs>

          {/* Gridlines horizontales suaves */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const tick = scaleMax * ratio;
            const y = yFor(tick);
            return (
              <g key={ratio}>
                <line
                  x1={MARGIN.left}
                  x2={MARGIN.left + PLOT_WIDTH}
                  y1={y}
                  y2={y}
                  stroke="var(--gridline)"
                  strokeDasharray={ratio === 0 ? undefined : "3 4"}
                  strokeWidth={1}
                />
                {(ratio === 0 || ratio === 0.5 || ratio === 1) && (
                  <text
                    x={MARGIN.left - 10}
                    y={y + 3}
                    textAnchor="end"
                    fontSize={10}
                    fill="var(--ink-muted)"
                  >
                    {formatCurrency(tick)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Linea de promedio diario */}
          {avgDaily > 0 && (
            <line
              x1={MARGIN.left}
              x2={MARGIN.left + PLOT_WIDTH}
              y1={yFor(avgDaily)}
              y2={yFor(avgDaily)}
              stroke="var(--series-2)"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              opacity={0.85}
            />
          )}

          {/* Eje base */}
          <line
            x1={MARGIN.left}
            x2={MARGIN.left + PLOT_WIDTH}
            y1={plotBottom}
            y2={plotBottom}
            stroke="var(--baseline)"
            strokeWidth={1}
          />

          {/* MODO AREA */}
          {mode === "area" && (
            <>
              <path d={areaPath} fill={`url(#area-grad-${gradId})`} />
              <path
                d={linePath}
                fill="none"
                stroke="var(--series-1)"
                strokeWidth={2.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Linea guia vertical en hover */}
              {hovered !== null && (
                <line
                  x1={points[hovered].x}
                  x2={points[hovered].x}
                  y1={MARGIN.top}
                  y2={plotBottom}
                  stroke="var(--series-1)"
                  strokeDasharray="3 3"
                  strokeWidth={1.25}
                  opacity={0.55}
                />
              )}
              {points.map((pt, i) => {
                const isPeak = i === maxIndex && data[i].total > 0;
                const isActive = hovered === i;
                return (
                  <g key={data[i].day}>
                    {(isActive || isPeak) && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 10 : 7}
                        fill="var(--series-1)"
                        opacity={0.2}
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isActive ? 5 : isPeak ? 4.5 : data.length <= 14 ? 3 : 2}
                      fill={isPeak ? "var(--series-2)" : "var(--series-1)"}
                      stroke="var(--card, #fff)"
                      strokeWidth={2}
                    />
                  </g>
                );
              })}
            </>
          )}

          {/* MODO BARRAS */}
          {mode === "bars" &&
            data.map((row, i) => {
              const barHeight = Math.max(0, plotBottom - yFor(row.total));
              const x = MARGIN.left + slot * i + (slot - barWidth) / 2;
              const y = yFor(row.total);
              const isDimmed = hovered !== null && hovered !== i;
              const isPeak = i === maxIndex && row.total > 0;
              return (
                <g
                  key={row.day}
                  style={{ opacity: isDimmed ? 0.42 : 1, transition: "opacity 160ms ease" }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barHeight}
                    rx={6}
                    ry={6}
                    fill={isPeak ? "var(--series-1)" : `url(#bar-grad-${gradId})`}
                  />
                  {barHeight > 6 && (
                    <rect
                      x={x}
                      y={plotBottom - 6}
                      width={barWidth}
                      height={6}
                      fill={isPeak ? "var(--series-1)" : `url(#bar-grad-${gradId})`}
                    />
                  )}
                </g>
              );
            })}

          {/* Etiqueta directa del pico */}
          {data[maxIndex]?.total > 0 && (
            <text
              x={points[maxIndex].x}
              y={Math.max(14, points[maxIndex].y - 12)}
              textAnchor="middle"
              fontSize={10}
              fontWeight={700}
              fill="var(--ink-primary)"
            >
              {formatCurrency(data[maxIndex].total)}
            </text>
          )}

          {/* Etiquetas eje X y zonas interactivas */}
          {data.map((row, i) => {
            const showLabel = i % labelEvery === 0 || i === data.length - 1;
            const cx = MARGIN.left + slot * i + slot / 2;
            return (
              <g key={`hit-${row.day}`}>
                {showLabel && (
                  <text
                    x={cx}
                    y={plotBottom + 18}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={hovered === i ? 700 : 400}
                    fill={hovered === i ? "var(--ink-primary)" : "var(--ink-muted)"}
                  >
                    {formatIsoDate(row.day)}
                  </text>
                )}
                <rect
                  x={MARGIN.left + slot * i}
                  y={MARGIN.top}
                  width={slot}
                  height={PLOT_HEIGHT}
                  fill="transparent"
                  className="cursor-pointer"
                  tabIndex={0}
                  role="button"
                  aria-label={`${formatIsoDate(row.day)}: ${formatCurrency(row.total)}, ${row.count} ventas`}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(i)}
                  onBlur={() => setHovered(null)}
                />
              </g>
            );
          })}
        </svg>

        {hovered !== null && (
          <ChartTooltip
            xPercent={(points[hovered].x / VB_WIDTH) * 100}
            yPercent={(points[hovered].y / VB_HEIGHT) * 100}
            visible
          >
            <p className="font-semibold text-foreground">
              {formatIsoDate(data[hovered].day)}
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-brand">
              {formatCurrency(data[hovered].total)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {data[hovered].count} {data[hovered].count === 1 ? "cuenta" : "cuentas"}
              {data[hovered].count > 0
                ? ` · Ticket prom. ${formatCurrency(data[hovered].total / data[hovered].count)}`
                : ""}
            </p>
          </ChartTooltip>
        )}
      </div>
    </div>
  );
}

export function DailySalesTable({ data }: DailySalesChartProps) {
  if (hasNoSales(data)) {
    return <ChartEmpty />;
  }

  const maxTotal = Math.max(...data.map((r) => r.total), 1);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Día</TableHead>
          <TableHead className="text-right">Cuentas</TableHead>
          <TableHead className="text-right">Ticket prom.</TableHead>
          <TableHead className="text-right">Total</TableHead>
          <TableHead className="hidden w-36 sm:table-cell">Volumen</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((row) => {
          const avg = row.count > 0 ? row.total / row.count : 0;
          const pct = Math.min(100, (row.total / maxTotal) * 100);
          return (
            <TableRow key={row.day}>
              <TableCell className="font-medium">{formatIsoDate(row.day)}</TableCell>
              <TableCell className="text-right font-mono">{row.count}</TableCell>
              <TableCell className="text-right font-mono text-muted-foreground">
                {row.count > 0 ? formatCurrency(avg) : "—"}
              </TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {formatCurrency(row.total)}
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-brand transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
