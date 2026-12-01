"use client";

import { useState } from "react";
import { CalculatorIcon, ChevronDownIcon, ChevronUpIcon, RotateCcwIcon } from "lucide-react";

import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

const DENOMINATIONS: { value: number; label: string; kind: "bill" | "coin" }[] = [
  { value: 1000, label: "$1,000", kind: "bill" },
  { value: 500, label: "$500", kind: "bill" },
  { value: 200, label: "$200", kind: "bill" },
  { value: 100, label: "$100", kind: "bill" },
  { value: 50, label: "$50", kind: "bill" },
  { value: 20, label: "$20", kind: "bill" },
  { value: 10, label: "$10", kind: "coin" },
  { value: 5, label: "$5", kind: "coin" },
  { value: 2, label: "$2", kind: "coin" },
  { value: 1, label: "$1", kind: "coin" },
  { value: 0.5, label: "$0.50", kind: "coin" },
];

interface CashDenominationCounterProps {
  onTotalChange: (totalFormatted: string) => void;
}

/**
 * Calculadora desplegable de billetes y monedas (MXN) para agilizar el conteo
 * fisico del cajon al cierre del turno.
 */
export function CashDenominationCounter({ onTotalChange }: CashDenominationCounterProps) {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<Record<number, number>>({});

  const total = DENOMINATIONS.reduce(
    (sum, d) => sum + d.value * (counts[d.value] ?? 0),
    0,
  );
  const totalPieces = Object.values(counts).reduce((sum, n) => sum + n, 0);

  function updateCount(denom: number, raw: number) {
    const safe = Number.isFinite(raw) ? Math.max(0, Math.min(9999, Math.floor(raw))) : 0;
    const next = { ...counts, [denom]: safe };
    setCounts(next);
    const nextTotal = DENOMINATIONS.reduce(
      (sum, d) => sum + d.value * (next[d.value] ?? 0),
      0,
    );
    onTotalChange(nextTotal.toFixed(2));
  }

  function handleReset() {
    setCounts({});
    onTotalChange("0.00");
  }

  return (
    <div className="rounded-xl border border-border/80 bg-muted/20 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-muted/40 transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          <CalculatorIcon className="size-3.5 text-brand" />
          <span>Conteo por billetes y monedas (MXN)</span>
          {totalPieces > 0 && (
            <span className="rounded-full bg-brand/15 px-2 py-0.5 font-mono text-[10px] font-bold text-brand">
              {formatCurrency(total)}
            </span>
          )}
        </span>
        {open ? (
          <ChevronUpIcon className="size-4 text-muted-foreground" />
        ) : (
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        )}
      </button>

      {open && (
        <div className="border-t border-border/70 p-3 space-y-3 bg-card/60">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {DENOMINATIONS.map((denom) => {
              const qty = counts[denom.value] ?? 0;
              const subtotal = qty * denom.value;
              return (
                <div
                  key={denom.value}
                  className={cn(
                    "flex flex-col gap-1 rounded-lg border p-2 transition-colors",
                    qty > 0
                      ? "border-brand/40 bg-brand/5"
                      : "border-border/70 bg-background/80",
                  )}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono font-bold text-foreground">{denom.label}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {denom.kind === "bill" ? "Billete" : "Moneda"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Restar ${denom.label}`}
                      onClick={() => updateCount(denom.value, qty - 1)}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50 text-xs font-bold hover:bg-muted"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={9999}
                      aria-label={`Cantidad de ${denom.label}`}
                      value={qty === 0 ? "" : qty}
                      placeholder="0"
                      onChange={(e) =>
                        updateCount(denom.value, e.target.value === "" ? 0 : Number(e.target.value))
                      }
                      className="h-6 w-full min-w-0 rounded-md border border-input bg-background px-1 text-center font-mono text-xs focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                    <button
                      type="button"
                      aria-label={`Sumar ${denom.label}`}
                      onClick={() => updateCount(denom.value, qty + 1)}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border bg-muted/50 text-xs font-bold hover:bg-muted"
                    >
                      +
                    </button>
                  </div>
                  {subtotal > 0 && (
                    <span className="text-right font-mono text-[10px] font-semibold text-brand">
                      {formatCurrency(subtotal)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-border/60 pt-2 text-xs">
            <span className="text-muted-foreground">
              Total contado:{" "}
              <strong className="font-mono text-foreground">{formatCurrency(total)}</strong>
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              <RotateCcwIcon className="size-3" />
              Limpiar conteo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
