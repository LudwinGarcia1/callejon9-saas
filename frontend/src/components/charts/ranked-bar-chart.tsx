import type { ReactNode } from "react";

import { ChartEmpty } from "./chart-empty";

export interface RankedBarRow {
  key: string;
  label: ReactNode;
  value: number;
  /** Texto a la derecha de la barra; por defecto, el valor formateado. */
  valueLabel?: string;
  /** Color de la barra; por defecto `--series-1`. */
  colorVar?: string;
}

interface RankedBarChartProps {
  rows: RankedBarRow[];
  ariaLabel: string;
  formatValue: (value: number) => string;
  /** Linea vertical de referencia, por ejemplo el objetivo del SLA. */
  threshold?: { value: number; label: string };
  emptyMessage?: string;
}

/**
 * Barras horizontales ordenadas, en HTML para que las etiquetas largas (rutas,
 * nombres de etapa) se lean completas en cualquier ancho. Una sola serie: el
 * titulo de la tarjeta la nombra y no hace falta leyenda.
 */
export function RankedBarChart({
  rows,
  ariaLabel,
  formatValue,
  threshold,
  emptyMessage = "Sin datos en el periodo seleccionado.",
}: RankedBarChartProps) {
  if (rows.length === 0 || rows.every((row) => row.value === 0)) {
    return <ChartEmpty message={emptyMessage} />;
  }

  const maxValue = Math.max(...rows.map((row) => row.value), threshold?.value ?? 0);
  const scaleMax = maxValue * 1.08 || 1;
  const percentFor = (value: number) => Math.min(100, (value / scaleMax) * 100);

  return (
    <figure aria-label={ariaLabel} className="flex flex-col gap-2.5">
      {threshold && (
        <div className="relative h-4 text-[10px]" style={{ color: "var(--ink-secondary)" }}>
          <span
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: `clamp(2.5rem, ${percentFor(threshold.value)}%, calc(100% - 2.5rem))` }}
          >
            {threshold.label}
          </span>
        </div>
      )}
      <ul className="flex flex-col gap-2.5">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="min-w-0 truncate" style={{ color: "var(--ink-primary)" }}>
                {row.label}
              </span>
              <span className="shrink-0 font-mono tabular-nums" style={{ color: "var(--ink-secondary)" }}>
                {row.valueLabel ?? formatValue(row.value)}
              </span>
            </div>
            <div className="relative h-2.5 w-full">
              <div
                className="absolute inset-y-0 left-0 rounded-r-[4px]"
                style={{
                  width: `${Math.max(percentFor(row.value), row.value > 0 ? 0.8 : 0)}%`,
                  backgroundColor: `var(${row.colorVar ?? "--series-1"})`,
                }}
              />
              {threshold && (
                <div
                  aria-hidden
                  className="absolute -inset-y-1 border-l border-dashed"
                  style={{ left: `${percentFor(threshold.value)}%`, borderColor: "var(--ink-secondary)" }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}
