"use client";

import { useState } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ChartEmpty } from "./chart-empty";
import { formatCurrency } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, type PaymentMethod, type PaymentMixRow } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PaymentMixChartProps {
  data: PaymentMixRow[];
}

const METHOD_COLORS: Record<PaymentMethod, string> = {
  CASH: "var(--series-3, #10b981)",
  CARD: "var(--series-1, #2a78d6)",
  TRANSFER: "var(--series-4, #6366f1)",
  MERCADOPAGO: "#009ee3",
  MIXED: "var(--series-2, #f59e0b)",
};

const RADIUS = 62;
const STROKE = 20;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Mezcla de metodos de pago: anillo Donut interactivo con lectura dinamica central
 * y desglose proporcional por metodo.
 */
export function PaymentMixChart({ data }: PaymentMixChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (data.length === 0) {
    return <ChartEmpty />;
  }

  const grandTotal = data.reduce((acc, row) => acc + row.total, 0);
  const totalCount = data.reduce((acc, row) => acc + row.count, 0);

  let accumulatedOffset = 0;
  const segments = data.map((row, idx) => {
    const fraction = grandTotal > 0 ? row.total / grandTotal : 0;
    const dashLength = Math.max(fraction * CIRCUMFERENCE, 0);
    const offset = accumulatedOffset;
    accumulatedOffset += dashLength;
    return {
      row,
      idx,
      color: METHOD_COLORS[row.method] || "var(--series-1)",
      dashArray: `${Math.max(0, dashLength - (data.length > 1 ? 2.5 : 0))} ${CIRCUMFERENCE}`,
      dashOffset: -offset,
    };
  });

  const activeRow = hovered !== null ? data[hovered] : null;

  return (
    <div className="flex flex-col items-center gap-5">
      {/* Anillo Donut interactivo */}
      <div className="relative flex items-center justify-center">
        <svg
          viewBox="0 0 176 176"
          className="size-44 -rotate-90 overflow-visible"
          role="img"
          aria-label="Ingresos por método de pago"
        >
          {/* Pista base */}
          <circle
            cx="88"
            cy="88"
            r={RADIUS}
            fill="none"
            stroke="var(--gridline)"
            strokeWidth={STROKE}
            opacity={0.4}
          />
          {segments.map((seg) => {
            const isHovered = hovered === seg.idx;
            const isDimmed = hovered !== null && !isHovered;
            return (
              <circle
                key={seg.row.method}
                cx="88"
                cy="88"
                r={RADIUS}
                fill="none"
                stroke={seg.color}
                strokeWidth={isHovered ? STROKE + 4 : STROKE}
                strokeDasharray={seg.dashArray}
                strokeDashoffset={seg.dashOffset}
                strokeLinecap="butt"
                className="cursor-pointer transition-all duration-200"
                style={{ opacity: isDimmed ? 0.35 : 1 }}
                tabIndex={0}
                role="button"
                aria-label={`${PAYMENT_METHOD_LABELS[seg.row.method]}: ${formatCurrency(seg.row.total)}, ${seg.row.count} pagos, ${seg.row.share.toFixed(1)}% del total`}
                onMouseEnter={() => setHovered(seg.idx)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(seg.idx)}
                onBlur={() => setHovered(null)}
              />
            );
          })}
        </svg>

        {/* Lectura dinamica en el centro del anillo */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          {activeRow ? (
            <>
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                {PAYMENT_METHOD_LABELS[activeRow.method]}
              </span>
              <span className="mt-0.5 font-display text-xl font-bold leading-none text-foreground">
                {activeRow.share.toFixed(1)}%
              </span>
              <span className="mt-1 font-mono text-[11px] font-semibold text-brand">
                {formatCurrency(activeRow.total)}
              </span>
            </>
          ) : (
            <>
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Total cobrado
              </span>
              <span className="mt-0.5 font-mono text-base font-bold leading-tight text-foreground">
                {formatCurrency(grandTotal)}
              </span>
              <span className="mt-0.5 text-[11px] text-muted-foreground">
                {totalCount} {totalCount === 1 ? "pago" : "pagos"}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Lista interactiva sincronizada con el Donut */}
      <div className="w-full space-y-2">
        {data.map((row, idx) => {
          const isHovered = hovered === idx;
          const color = METHOD_COLORS[row.method] || "var(--series-1)";
          return (
            <button
              key={row.method}
              type="button"
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(idx)}
              onBlur={() => setHovered(null)}
              className={cn(
                "w-full rounded-xl border p-2.5 text-left transition-all",
                isHovered
                  ? "border-brand/50 bg-brand/5 shadow-xs"
                  : "border-border/70 bg-muted/20 hover:bg-muted/40",
              )}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <span className="font-semibold text-foreground truncate">
                    {PAYMENT_METHOD_LABELS[row.method]}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    ({row.count})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-semibold text-foreground">
                    {formatCurrency(row.total)}
                  </span>
                  <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
                    {row.share.toFixed(1)}%
                  </span>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, row.share)}%`, backgroundColor: color }}
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PaymentMixTable({ data }: PaymentMixChartProps) {
  if (data.length === 0) {
    return <ChartEmpty />;
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Método</TableHead>
          <TableHead className="text-right">Pagos</TableHead>
          <TableHead className="text-right">Total</TableHead>
          <TableHead className="text-right">Participación</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((row) => (
          <TableRow key={row.method}>
            <TableCell className="font-medium">
              <span className="inline-flex items-center gap-2">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: METHOD_COLORS[row.method] || "var(--series-1)" }}
                />
                {PAYMENT_METHOD_LABELS[row.method]}
              </span>
            </TableCell>
            <TableCell className="text-right font-mono">{row.count}</TableCell>
            <TableCell className="text-right font-mono font-semibold">
              {formatCurrency(row.total)}
            </TableCell>
            <TableCell className="text-right font-mono">{row.share.toFixed(1)}%</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
