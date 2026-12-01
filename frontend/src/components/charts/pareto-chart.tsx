"use client";

import { useId, useState } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ChartEmpty } from "./chart-empty";
import { ChartLegend } from "./chart-legend";
import { ChartTooltip } from "./chart-tooltip";
import { formatCurrency } from "@/lib/format";
import type { ParetoRow } from "@/lib/types";

const VB_WIDTH = 760;
const VB_HEIGHT = 350;
const MARGIN = { top: 38, right: 24, bottom: 76, left: 46 };
const PLOT_WIDTH = VB_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = VB_HEIGHT - MARGIN.top - MARGIN.bottom;
const REFERENCE_LINE = 80;
const Y_TICKS = [0, 20, 40, 60, 80, 100];

function truncate(label: string, max = 14): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

function yFor(value: number): number {
  return MARGIN.top + PLOT_HEIGHT - (value / 100) * PLOT_HEIGHT;
}

interface ParetoChartProps {
  data: ParetoRow[];
}

/**
 * Determina que productos forman el nucleo vital (Clase A) que acumula hasta
 * el 80% de ingresos (incluyendo el producto que cruza el umbral del 80%).
 */
function computeVitalCutoffIndex(data: ParetoRow[]): number {
  const firstCrossing = data.findIndex((row) => row.cumulativeShare >= REFERENCE_LINE);
  return firstCrossing === -1 ? data.length - 1 : firstCrossing;
}

/**
 * Diagrama de Pareto 80/20 (CRISP-DM): barras diferenciadas entre productos
 * vitales (Clase A - color de marca) y complementarios (Clase B), mas curva
 * acumulada con banda de umbral 80%.
 */
export function ParetoChart({ data }: ParetoChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const gradId = useId().replace(/:/g, "");

  if (data.length === 0) {
    return <ChartEmpty />;
  }

  const slot = PLOT_WIDTH / data.length;
  const barWidth = Math.min(slot * 0.64, 44);
  const plotBottom = MARGIN.top + PLOT_HEIGHT;
  const vitalCutoff = computeVitalCutoffIndex(data);

  const points = data.map((row, i) => ({
    cx: MARGIN.left + slot * i + slot / 2,
    cy: yFor(row.cumulativeShare),
  }));
  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(" ");

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ChartLegend
          items={[
            { colorVar: "--series-1", label: "Clase A · Vital 80% ingresos" },
            { colorVar: "--series-1-muted", label: "Clase B · Complementarios" },
            { colorVar: "--series-2", label: "% Acumulado" },
          ]}
        />
        <span className="rounded-full border border-brand/30 bg-brand/10 px-2.5 py-0.5 text-[11px] font-semibold text-brand">
          {vitalCutoff + 1} de {data.length} {data.length === 1 ? "producto genera" : "productos generan"} el{" "}
          {data[vitalCutoff]?.cumulativeShare.toFixed(0)}% de tus ingresos
        </span>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
          className="w-full overflow-visible"
          role="img"
          aria-label="Diagrama de Pareto de productos por ingreso"
        >
          <defs>
            <linearGradient id={`pareto-vital-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--series-1)" stopOpacity="1" />
              <stop offset="100%" stopColor="var(--series-1)" stopOpacity="0.65" />
            </linearGradient>
          </defs>

          {/* Banda sutil de la Zona Vital (0% -> 80%) */}
          <rect
            x={MARGIN.left}
            y={yFor(REFERENCE_LINE)}
            width={PLOT_WIDTH}
            height={plotBottom - yFor(REFERENCE_LINE)}
            fill="var(--series-1-soft)"
            opacity={0.28}
            rx={4}
          />

          {Y_TICKS.map((tick) => (
            <g key={tick}>
              <line
                x1={MARGIN.left}
                x2={MARGIN.left + PLOT_WIDTH}
                y1={yFor(tick)}
                y2={yFor(tick)}
                stroke={tick === REFERENCE_LINE ? "var(--series-2)" : "var(--gridline)"}
                strokeWidth={tick === REFERENCE_LINE ? 1.5 : 1}
                strokeDasharray={tick === REFERENCE_LINE ? "5 4" : tick === 0 ? undefined : "2 4"}
                opacity={tick === REFERENCE_LINE ? 0.9 : 1}
              />
              <text
                x={MARGIN.left - 10}
                y={yFor(tick) + 3}
                textAnchor="end"
                fontSize={10}
                fontWeight={tick === REFERENCE_LINE ? 700 : 400}
                fill={tick === REFERENCE_LINE ? "var(--series-2)" : "var(--ink-muted)"}
              >
                {tick}%
              </text>
            </g>
          ))}

          {/* Etiqueta flotante del umbral 80% */}
          <g transform={`translate(${MARGIN.left + PLOT_WIDTH - 78}, ${yFor(REFERENCE_LINE) - 18})`}>
            <rect width="78" height="16" rx="8" fill="var(--series-2)" opacity="0.18" />
            <text
              x="39"
              y="11"
              textAnchor="middle"
              fontSize={9}
              fontWeight={700}
              fill="var(--series-2)"
            >
              Umbral 80/20
            </text>
          </g>

          {/* Eje base (0%). */}
          <line
            x1={MARGIN.left}
            x2={MARGIN.left + PLOT_WIDTH}
            y1={plotBottom}
            y2={plotBottom}
            stroke="var(--baseline)"
            strokeWidth={1}
          />

          {/* Barras de participacion */}
          {data.map((row, i) => {
            const barHeight = Math.max(0, plotBottom - yFor(row.revenueShare));
            const x = MARGIN.left + slot * i + (slot - barWidth) / 2;
            const y = yFor(row.revenueShare);
            const isVital = i <= vitalCutoff;
            const isDimmed = hovered !== null && hovered !== i;
            const fill = isVital ? `url(#pareto-vital-${gradId})` : "var(--series-1-muted)";

            return (
              <g
                key={row.productName}
                style={{ opacity: isDimmed ? 0.35 : 1, transition: "opacity 160ms ease" }}
              >
                <rect x={x} y={y} width={barWidth} height={barHeight} rx={5} ry={5} fill={fill} />
                {barHeight > 5 && (
                  <rect x={x} y={plotBottom - 5} width={barWidth} height={5} fill={fill} />
                )}
                {row.revenueShare >= 8 && (
                  <text
                    x={x + barWidth / 2}
                    y={Math.max(MARGIN.top + 10, y - 5)}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={600}
                    fill="var(--ink-secondary)"
                  >
                    {row.revenueShare.toFixed(0)}%
                  </text>
                )}
                <text
                  x={x + barWidth / 2}
                  y={plotBottom + 14}
                  textAnchor="end"
                  fontSize={10}
                  fontWeight={hovered === i ? 700 : 400}
                  fill={hovered === i ? "var(--ink-primary)" : "var(--ink-muted)"}
                  transform={`rotate(-32 ${x + barWidth / 2} ${plotBottom + 14})`}
                >
                  {truncate(row.productName)}
                </text>
              </g>
            );
          })}

          {/* Curva acumulada */}
          <path
            d={linePath}
            fill="none"
            stroke="var(--series-2)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.map((point, i) => {
            const isActive = hovered === i;
            return (
              <g key={`dot-${data[i].productName}`}>
                {isActive && (
                  <circle cx={point.cx} cy={point.cy} r={9} fill="var(--series-2)" opacity={0.25} />
                )}
                <circle
                  cx={point.cx}
                  cy={point.cy}
                  r={isActive ? 5 : 3.5}
                  fill="var(--series-2)"
                  stroke="var(--card, #fff)"
                  strokeWidth={2}
                />
                <rect
                  x={MARGIN.left + slot * i}
                  y={MARGIN.top}
                  width={slot}
                  height={PLOT_HEIGHT}
                  fill="transparent"
                  className="cursor-pointer"
                  tabIndex={0}
                  role="button"
                  aria-label={`${data[i].productName}: ${formatCurrency(data[i].revenue)}, ${data[i].revenueShare.toFixed(1)}% del ingreso, ${data[i].cumulativeShare.toFixed(1)}% acumulado`}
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
            xPercent={(points[hovered].cx / VB_WIDTH) * 100}
            yPercent={(points[hovered].cy / VB_HEIGHT) * 100}
            visible
          >
            <div className="flex items-center gap-1.5">
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                style={{
                  backgroundColor: hovered <= vitalCutoff ? "var(--series-1-soft)" : "var(--muted)",
                  color: hovered <= vitalCutoff ? "var(--series-1)" : "var(--ink-secondary)",
                }}
              >
                {hovered <= vitalCutoff ? "Clase A" : "Clase B"}
              </span>
              <p className="font-semibold text-foreground">{data[hovered].productName}</p>
            </div>
            <p className="mt-1 font-mono text-sm font-bold text-brand">
              {formatCurrency(data[hovered].revenue)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Participación: <strong>{data[hovered].revenueShare.toFixed(1)}%</strong> · Acumulado:{" "}
              <strong>{data[hovered].cumulativeShare.toFixed(1)}%</strong>
            </p>
          </ChartTooltip>
        )}
      </div>
    </div>
  );
}

export function ParetoTable({ data }: ParetoChartProps) {
  if (data.length === 0) {
    return <ChartEmpty />;
  }

  const vitalCutoff = computeVitalCutoffIndex(data);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Producto</TableHead>
          <TableHead>Clase</TableHead>
          <TableHead className="text-right">Ingresos</TableHead>
          <TableHead className="text-right">Participación</TableHead>
          <TableHead className="text-right">Acumulado</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((row, idx) => {
          const isVital = idx <= vitalCutoff;
          return (
            <TableRow key={row.productName}>
              <TableCell className="font-medium">{row.productName}</TableCell>
              <TableCell>
                <span
                  className={
                    isVital
                      ? "inline-flex items-center rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-bold text-brand"
                      : "inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground"
                  }
                >
                  {isVital ? "Vital (A)" : "Secundario (B)"}
                </span>
              </TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {formatCurrency(row.revenue)}
              </TableCell>
              <TableCell className="text-right font-mono">{row.revenueShare.toFixed(1)}%</TableCell>
              <TableCell className="text-right font-mono text-muted-foreground">
                {row.cumulativeShare.toFixed(1)}%
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
