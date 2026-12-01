"use client";

import { AwardIcon, LayersIcon, TrophyIcon } from "lucide-react";

import { ChartEmpty } from "./chart-empty";
import { formatCurrency } from "@/lib/format";
import type { CategoryRevenueRow, TopProductRow } from "@/lib/types";
import { cn } from "@/lib/utils";

const RANK_STYLES = [
  "bg-amber-500/20 text-amber-600 dark:text-amber-300 border-amber-500/40",
  "bg-slate-400/20 text-slate-600 dark:text-slate-300 border-slate-400/40",
  "bg-orange-500/20 text-orange-700 dark:text-orange-300 border-orange-500/40",
];

/** Podio visual de los 5 productos con mayor volumen de unidades vendidas. */
export function TopProductsPodium({ data }: { data: TopProductRow[] }) {
  if (data.length === 0) {
    return <ChartEmpty message="Aún no hay productos vendidos en este rango." />;
  }

  const maxQty = Math.max(...data.map((item) => item.quantity), 1);

  return (
    <div className="space-y-2.5">
      {data.map((item, idx) => {
        const pct = Math.max(6, (item.quantity / maxQty) * 100);
        const rankStyle =
          RANK_STYLES[idx] ?? "bg-muted text-muted-foreground border-border/70";
        return (
          <div
            key={item.productName}
            className="group relative overflow-hidden rounded-xl border border-border/70 bg-muted/20 p-3 transition-all hover:border-brand/40 hover:bg-muted/35"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold",
                    rankStyle,
                  )}
                >
                  {idx === 0 ? <TrophyIcon className="size-3.5" /> : `#${idx + 1}`}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {item.productName}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    <strong className="font-mono text-foreground">{item.quantity}</strong>{" "}
                    {item.quantity === 1 ? "unidad vendida" : "unidades vendidas"}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="font-mono text-sm font-bold text-brand">
                  {formatCurrency(item.revenue)}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {formatCurrency(item.quantity > 0 ? item.revenue / item.quantity : 0)} / ud.
                </p>
              </div>
            </div>

            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${pct}%`,
                  background:
                    idx === 0
                      ? "linear-gradient(90deg, var(--series-1), var(--series-2))"
                      : "var(--series-1)",
                  opacity: idx === 0 ? 1 : Math.max(0.45, 0.9 - idx * 0.12),
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const CATEGORY_PALETTE = [
  "var(--series-1)",
  "var(--series-3)",
  "var(--series-2)",
  "var(--series-4)",
  "#ec4899",
  "#14b8a6",
];

/** Desglose proporcional de ingresos y unidades por categoria del menu. */
export function CategoryBreakdownList({ data }: { data: CategoryRevenueRow[] }) {
  if (data.length === 0) {
    return <ChartEmpty message="No hay ventas agrupadas por categoría en este periodo." />;
  }

  return (
    <div className="space-y-3">
      {/* Barra apilada de distribucion global */}
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted p-0.5 gap-0.5">
        {data.map((cat, idx) => (
          <div
            key={cat.categoryName}
            title={`${cat.categoryName}: ${cat.share.toFixed(1)}%`}
            className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-500"
            style={{
              width: `${Math.max(2, cat.share)}%`,
              backgroundColor: CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length],
            }}
          />
        ))}
      </div>

      {/* Filas por categoria */}
      <div className="space-y-2">
        {data.map((cat, idx) => {
          const color = CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length];
          return (
            <div
              key={cat.categoryName}
              className="rounded-xl border border-border/70 bg-muted/20 p-2.5 transition-colors hover:bg-muted/35"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded-md text-white"
                    style={{ backgroundColor: color }}
                  >
                    {idx === 0 ? <AwardIcon className="size-3.5" /> : <LayersIcon className="size-3.5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{cat.categoryName}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {cat.units} {cat.units === 1 ? "unidad" : "unidades"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold text-foreground">
                    {formatCurrency(cat.revenue)}
                  </span>
                  <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
                    {cat.share.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
