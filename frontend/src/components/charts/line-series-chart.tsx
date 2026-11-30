"use client";

import { useState } from "react";

import { ChartEmpty } from "./chart-empty";
import { ChartLegend } from "./chart-legend";
import { ChartTooltip } from "./chart-tooltip";

const VB_WIDTH = 640;
const VB_HEIGHT = 240;
const MARGIN = { top: 20, right: 16, bottom: 34, left: 56 };
const PLOT_WIDTH = VB_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = VB_HEIGHT - MARGIN.top - MARGIN.bottom;
const MAX_X_LABELS = 6;

export interface ChartSeries {
  key: string;
  label: string;
  /** Variable CSS del color, ej. `--series-1`. */
  colorVar: string;
}

export interface ChartPoint {
  /** Segundos Unix. */
  timestamp: number;
  values: Record<string, number | null>;
}

interface LineSeriesChartProps {
  points: ChartPoint[];
  series: ChartSeries[];
  ariaLabel: string;
  formatValue: (value: number) => string;
  formatTime: (timestamp: number) => string;
  /** Linea de referencia, por ejemplo el objetivo del SLA. */
  threshold?: { value: number; label: string };
  emptyMessage?: string;
}

function hasData(points: ChartPoint[], series: ChartSeries[]): boolean {
  return points.some((point) =>
    series.some((s) => {
      const value = point.values[s.key];
      return value !== null && value !== undefined && value > 0;
    }),
  );
}

/**
 * Serie temporal de una o varias lineas sobre un solo eje. Con un umbral, la
 * linea punteada marca el objetivo: el lector ve de un vistazo cuando se cruzo.
 * Los huecos (null) cortan la linea en vez de inventar un cero.
 */
export function LineSeriesChart({
  points,
  series,
  ariaLabel,
  formatValue,
  formatTime,
  threshold,
  emptyMessage = "Sin datos en el periodo seleccionado.",
}: LineSeriesChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (points.length === 0 || !hasData(points, series)) {
    return <ChartEmpty message={emptyMessage} />;
  }

  const allValues = points.flatMap((point) =>
    series.map((s) => point.values[s.key]).filter((v): v is number => v !== null && v !== undefined),
  );
  const maxValue = Math.max(...allValues, threshold?.value ?? 0);
  const scaleMax = maxValue * 1.1 || 1;
  const count = points.length;
  const slot = PLOT_WIDTH / count;
  const plotBottom = MARGIN.top + PLOT_HEIGHT;

  const xFor = (index: number) =>
    count === 1 ? MARGIN.left + PLOT_WIDTH / 2 : MARGIN.left + (index * PLOT_WIDTH) / (count - 1);
  const yFor = (value: number) => MARGIN.top + PLOT_HEIGHT - (value / scaleMax) * PLOT_HEIGHT;
  const labelEvery = Math.ceil(count / MAX_X_LABELS);

  function pathFor(key: string): string {
    let path = "";
    let drawing = false;
    points.forEach((point, index) => {
      const value = point.values[key];
      if (value === null || value === undefined) {
        drawing = false;
        return;
      }
      path += `${drawing ? "L" : "M"}${xFor(index).toFixed(1)},${yFor(value).toFixed(1)} `;
      drawing = true;
    });
    return path.trim();
  }

  const hoveredPoint = hovered === null ? null : points[hovered];

  return (
    <div className="flex flex-col gap-3">
      {series.length > 1 && (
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
              <text
                x={MARGIN.left - 8}
                y={yFor(tick) + 3}
                textAnchor="end"
                fontSize={9}
                fill="var(--ink-muted)"
              >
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

          {threshold && (
            <g>
              <line
                x1={MARGIN.left}
                x2={MARGIN.left + PLOT_WIDTH}
                y1={yFor(threshold.value)}
                y2={yFor(threshold.value)}
                stroke="var(--ink-secondary)"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
              <text
                x={MARGIN.left + PLOT_WIDTH}
                y={yFor(threshold.value) - 5}
                textAnchor="end"
                fontSize={9}
                fill="var(--ink-secondary)"
              >
                {threshold.label}
              </text>
            </g>
          )}

          {points.map((point, index) =>
            index % labelEvery === 0 ? (
              <text
                key={point.timestamp}
                x={xFor(index)}
                y={plotBottom + 16}
                textAnchor="middle"
                fontSize={9}
                fill="var(--ink-muted)"
              >
                {formatTime(point.timestamp)}
              </text>
            ) : null,
          )}

          {hovered !== null && (
            <line
              x1={xFor(hovered)}
              x2={xFor(hovered)}
              y1={MARGIN.top}
              y2={plotBottom}
              stroke="var(--baseline)"
              strokeWidth={1}
            />
          )}

          {series.map((s) => (
            <path
              key={s.key}
              d={pathFor(s.key)}
              fill="none"
              stroke={`var(${s.colorVar})`}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {/* Marcadores solo donde ayudan: el punto bajo el cursor o un punto aislado. */}
          {series.map((s) =>
            points.map((point, index) => {
              const value = point.values[s.key];
              const prev = points[index - 1]?.values[s.key];
              const next = points[index + 1]?.values[s.key];
              const isolated = (prev === null || prev === undefined) && (next === null || next === undefined);
              if (value === null || value === undefined || (hovered !== index && !isolated)) {
                return null;
              }
              return (
                <circle
                  key={`${s.key}-${point.timestamp}`}
                  cx={xFor(index)}
                  cy={yFor(value)}
                  r={4}
                  fill={`var(${s.colorVar})`}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              );
            }),
          )}

          {points.map((point, index) => (
            <rect
              key={`hit-${point.timestamp}`}
              x={xFor(index) - slot / 2}
              y={MARGIN.top}
              width={slot}
              height={PLOT_HEIGHT}
              fill="transparent"
              tabIndex={0}
              role="button"
              aria-label={`${formatTime(point.timestamp)}: ${series
                .map((s) => {
                  const value = point.values[s.key];
                  return `${s.label} ${value === null || value === undefined ? "sin datos" : formatValue(value)}`;
                })
                .join(", ")}`}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(index)}
              onBlur={() => setHovered(null)}
            />
          ))}
        </svg>

        {hoveredPoint && hovered !== null && (
          <ChartTooltip
            xPercent={(xFor(hovered) / VB_WIDTH) * 100}
            yPercent={
              (yFor(
                Math.max(
                  0,
                  ...series.map((s) => hoveredPoint.values[s.key] ?? 0),
                ),
              ) /
                VB_HEIGHT) *
              100
            }
            visible
          >
            <p className="font-medium" style={{ color: "var(--ink-primary)" }}>
              {formatTime(hoveredPoint.timestamp)}
            </p>
            {series.map((s) => {
              const value = hoveredPoint.values[s.key];
              return (
                <p key={s.key} className="flex items-center gap-1.5" style={{ color: "var(--ink-secondary)" }}>
                  <span
                    aria-hidden
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: `var(${s.colorVar})` }}
                  />
                  {s.label}: {value === null || value === undefined ? "sin datos" : formatValue(value)}
                </p>
              );
            })}
          </ChartTooltip>
        )}
      </div>
    </div>
  );
}
