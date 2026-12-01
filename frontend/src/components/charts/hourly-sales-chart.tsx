"use client";

import { useState } from "react";
import { FlameIcon } from "lucide-react";

import { ChartEmpty } from "./chart-empty";
import { ChartTooltip } from "./chart-tooltip";
import { formatCurrency } from "@/lib/format";
import type { SalesByHourRow } from "@/lib/types";

const VB_WIDTH = 640;
const VB_HEIGHT = 235;
const MARGIN = { top: 26, right: 16, bottom: 38, left: 54 };
const PLOT_WIDTH = VB_WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = VB_HEIGHT - MARGIN.top - MARGIN.bottom;

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function formatHourShort(hour: number): string {
  return `${String(hour).padStart(2, "0")}h`;
}

interface HourlySalesChartProps {
  data: SalesByHourRow[];
}

/**
 * Distribucion por hora del dia (0-23h) con intensidad termica proporcional al
 * volumen y resaltado dorado en la hora pico del restaurante.
 */
export function HourlySalesChart({ data }: HourlySalesChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  const hasSales = data.some((row) => row.count > 0 || row.total > 0);
  if (!hasSales) {
    return <ChartEmpty message="Aún no hay ventas registradas por hora en este periodo." />;
  }

  // Mostrar ventana operativa limpia: desde la primera hora con actividad (o 08h) hasta la ultima (o 23h)
  const firstActive = data.findIndex((r) => r.count > 0 || r.total > 0);
  const lastActive = [...data].reverse().findIndex((r) => r.count > 0 || r.total > 0);
  const lastActiveIdx = lastActive === -1 ? 23 : data.length - 1 - lastActive;

  const startHour = Math.max(0, Math.min(firstActive, 8));
  const endHour = Math.min(23, Math.max(lastActiveIdx, 22));
  const visible = data.slice(startHour, endHour + 1);

  const maxTotal = Math.max(...visible.map((r) => r.total), 1);
  const scaleMax = maxTotal * 1.15;
  const peakIndex = visible.reduce((best, r, i) => (r.total > visible[best].total ? i : best), 0);
  const peakRow = visible[peakIndex];

  const plotBottom = MARGIN.top + PLOT_HEIGHT;
  const slot = PLOT_WIDTH / visible.length;
  const barWidth = Math.min(slot * 0.66, 28);
  const yFor = (val: number) => MARGIN.top + PLOT_HEIGHT - (val / scaleMax) * PLOT_HEIGHT;

  return (
    <div className="flex flex-col gap-3">
      {peakRow && peakRow.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            <FlameIcon className="size-3.5" />
            Hora pico: {formatHour(peakRow.hour)} – {formatHour((peakRow.hour + 1) % 24)} (
            {formatCurrency(peakRow.total)})
          </span>
          <span className="text-[11px] text-muted-foreground">
            {peakRow.count} {peakRow.count === 1 ? "cuenta cerrada" : "cuentas cerradas"}
          </span>
        </div>
      )}

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
          className="w-full overflow-visible"
          role="img"
          aria-label="Ventas por hora del dia"
        >
          {[0, 0.5, 1].map((ratio) => {
            const val = scaleMax * ratio;
            const y = yFor(val);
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
                <text
                  x={MARGIN.left - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize={9}
                  fill="var(--ink-muted)"
                >
                  {formatCurrency(val)}
                </text>
              </g>
            );
          })}

          <line
            x1={MARGIN.left}
            x2={MARGIN.left + PLOT_WIDTH}
            y1={plotBottom}
            y2={plotBottom}
            stroke="var(--baseline)"
            strokeWidth={1}
          />

          {visible.map((row, i) => {
            const intensity = row.total / maxTotal;
            const barHeight = Math.max(row.total > 0 ? 4 : 0, plotBottom - yFor(row.total));
            const x = MARGIN.left + slot * i + (slot - barWidth) / 2;
            const y = plotBottom - barHeight;
            const isPeak = i === peakIndex && row.total > 0;
            const isDimmed = hovered !== null && hovered !== i;
            const barOpacity = isPeak ? 1 : 0.35 + intensity * 0.65;

            return (
              <g
                key={row.hour}
                style={{ opacity: isDimmed ? 0.35 : 1, transition: "opacity 150ms ease" }}
              >
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={4}
                  ry={4}
                  fill={isPeak ? "var(--series-2)" : "var(--series-1)"}
                  fillOpacity={barOpacity}
                />
                {(i % 2 === 0 || isPeak) && (
                  <text
                    x={MARGIN.left + slot * i + slot / 2}
                    y={plotBottom + 16}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={isPeak || hovered === i ? 700 : 400}
                    fill={
                      isPeak
                        ? "var(--series-2)"
                        : hovered === i
                        ? "var(--ink-primary)"
                        : "var(--ink-muted)"
                    }
                  >
                    {formatHourShort(row.hour)}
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
                  aria-label={`${formatHour(row.hour)}: ${formatCurrency(row.total)}, ${row.count} cuentas`}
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
            xPercent={((MARGIN.left + slot * hovered + slot / 2) / VB_WIDTH) * 100}
            yPercent={(yFor(visible[hovered].total) / VB_HEIGHT) * 100}
            visible
          >
            <p className="font-semibold text-foreground">
              {formatHour(visible[hovered].hour)} – {formatHour((visible[hovered].hour + 1) % 24)}
            </p>
            <p className="mt-0.5 font-mono text-sm font-bold text-brand">
              {formatCurrency(visible[hovered].total)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {visible[hovered].count} {visible[hovered].count === 1 ? "cuenta" : "cuentas"}
            </p>
          </ChartTooltip>
        )}
      </div>
    </div>
  );
}
