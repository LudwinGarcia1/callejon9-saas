"use client";

import { useState } from "react";

import { ChartEmpty } from "./chart-empty";
import { ChartLegend } from "./chart-legend";
import { ChartTooltip } from "./chart-tooltip";
import type { ChartPoint, ChartSeries } from "./line-series-chart";

const VB_WIDTH = 640;
const VB_HEIGHT = 240;
const MARGIN = { top: 20, right: 16, bottom: 34, left: 56 };
const PLOT_WIDTH = VB_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = VB_HEIGHT - MARGIN.top - MARGIN.bottom;
const MAX_X_LABELS = 6;
/** Separacion de superficie entre segmentos apilados. */
const SEGMENT_GAP = 2;
const RADIUS = 3;

interface StackedBarChartProps {
  points: ChartPoint[];
  /** En orden de apilado, de la base hacia arriba. */
  series: ChartSeries[];
  ariaLabel: string;
  formatValue: (value: number) => string;
  formatTime: (timestamp: number) => string;
  emptyMessage?: string;
  /** Falso cuando la tarjeta ya identifica cada serie con texto y color (por ejemplo, con sus totales). */
  showLegend?: boolean;
}

function totalOf(point: ChartPoint, series: ChartSeries[]): number {
  return series.reduce((sum, s) => sum + (point.values[s.key] ?? 0), 0);
}

/** Rectangulo con solo las esquinas superiores redondeadas: el extremo de dato. */
function roundedTop(x: number, y: number, width: number, height: number): string {
  const r = Math.min(RADIUS, height, width / 2);
  return `M${x},${y + height} V${y + r} Q${x},${y} ${x + r},${y} H${x + width - r} Q${x + width},${y} ${x + width},${y + r} V${y + height} Z`;
}

/**
 * Barras apiladas por intervalo: la altura es el volumen total y cada
 * segmento su composicion. Si una serie es una severidad, la leyenda la nombra
 * con texto: el color nunca carga el significado solo.
 */
export function StackedBarChart({
  points,
  series,
  ariaLabel,
  formatValue,
  formatTime,
  emptyMessage = "Sin datos en el periodo seleccionado.",
  showLegend = true,
}: StackedBarChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (points.length === 0 || points.every((point) => totalOf(point, series) === 0)) {
    return <ChartEmpty message={emptyMessage} />;
  }

  const maxTotal = Math.max(...points.map((point) => totalOf(point, series)));
  const scaleMax = maxTotal * 1.1 || 1;
  const plotBottom = MARGIN.top + PLOT_HEIGHT;
  const slot = PLOT_WIDTH / points.length;
  const barWidth = Math.max(2, Math.min(slot * 0.6, 32));
  const labelEvery = Math.ceil(points.length / MAX_X_LABELS);
  const heightFor = (value: number) => (value / scaleMax) * PLOT_HEIGHT;
  const yFor = (value: number) => plotBottom - heightFor(value);

  return (
    <div className="flex flex-col gap-3">
      {showLegend && series.length > 1 && (
        <ChartLegend items={series.map((s) => ({ colorVar: s.colorVar, label: s.label }))} />
      )}
      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
          className="w-full"
          style={{ backgroundColor: "var(--surface)" }}
          role="img"
          aria-label={ariaLabel}
        >
          {[0, scaleMax / 2, scaleMax].map((tick) => (
            <g key={tick}>
              <line
                x1={MARGIN.left}
                x2={MARGIN.left + PLOT_WIDTH}
                y1={yFor(tick)}
                y2={yFor(tick)}
                stroke="var(--gridline)"
                strokeWidth={1}
              />
              <text x={MARGIN.left - 8} y={yFor(tick) + 3} textAnchor="end" fontSize={9} fill="var(--ink-muted)">
                {formatValue(tick)}
              </text>
            </g>
          ))}
          <line
            x1={MARGIN.left}
            x2={MARGIN.left + PLOT_WIDTH}
            y1={plotBottom}
            y2={plotBottom}
            stroke="var(--baseline)"
            strokeWidth={1}
          />

          {points.map((point, index) => {
            const x = MARGIN.left + slot * index + (slot - barWidth) / 2;
            const visible = series.filter((s) => (point.values[s.key] ?? 0) > 0);
            let base = plotBottom;
            return (
              <g key={point.timestamp} opacity={hovered === null || hovered === index ? 1 : 0.55}>
                {visible.map((s, segmentIndex) => {
                  const value = point.values[s.key] ?? 0;
                  const isTop = segmentIndex === visible.length - 1;
                  const fullHeight = heightFor(value);
                  const gap = segmentIndex > 0 ? SEGMENT_GAP : 0;
                  const height = Math.max(1, fullHeight - gap);
                  const y = base - gap - height;
                  base = y;
                  return isTop ? (
                    <path key={s.key} d={roundedTop(x, y, barWidth, height)} fill={`var(${s.colorVar})`} />
                  ) : (
                    <rect key={s.key} x={x} y={y} width={barWidth} height={height} fill={`var(${s.colorVar})`} />
                  );
                })}
                {index % labelEvery === 0 && (
                  <text
                    x={MARGIN.left + slot * index + slot / 2}
                    y={plotBottom + 16}
                    textAnchor="middle"
                    fontSize={9}
                    fill="var(--ink-muted)"
                  >
                    {formatTime(point.timestamp)}
                  </text>
                )}
                <rect
                  x={MARGIN.left + slot * index}
                  y={MARGIN.top}
                  width={slot}
                  height={PLOT_HEIGHT}
                  fill="transparent"
                  tabIndex={0}
                  role="button"
                  aria-label={`${formatTime(point.timestamp)}: ${series
                    .map((s) => `${s.label} ${formatValue(point.values[s.key] ?? 0)}`)
                    .join(", ")}`}
                  onMouseEnter={() => setHovered(index)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(index)}
                  onBlur={() => setHovered(null)}
                />
              </g>
            );
          })}
        </svg>

        {hovered !== null && (
          <ChartTooltip
            xPercent={((MARGIN.left + slot * hovered + slot / 2) / VB_WIDTH) * 100}
            yPercent={(yFor(totalOf(points[hovered], series)) / VB_HEIGHT) * 100}
            visible
          >
            <p className="font-medium" style={{ color: "var(--ink-primary)" }}>
              {formatTime(points[hovered].timestamp)} · {formatValue(totalOf(points[hovered], series))}
            </p>
            {[...series].reverse().map((s) => (
              <p key={s.key} className="flex items-center gap-1.5" style={{ color: "var(--ink-secondary)" }}>
                <span
                  aria-hidden
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: `var(${s.colorVar})` }}
                />
                {s.label}: {formatValue(points[hovered].values[s.key] ?? 0)}
              </p>
            ))}
          </ChartTooltip>
        )}
      </div>
    </div>
  );
}
