"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangleIcon, ChefHatIcon, PlusIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatCurrency } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import type { InventoryItemResponse, RecipeIngredientInput } from "@/lib/types";

interface ProductRecipeEditorProps {
  value: RecipeIngredientInput[];
  onChange: (next: RecipeIngredientInput[]) => void;
  autoDisableOnOutOfStock: boolean;
  onAutoDisableChange: (next: boolean) => void;
  salePrice: number;
  disabled?: boolean;
}

/**
 * Editor de Receta / Escandallo para un platillo: liga insumos de inventario,
 * calcula costo real + utilidad + margen bruto en vivo y permite activar el
 * marcado automatico como "Agotado (86'd)" cuando falta stock.
 */
export function ProductRecipeEditor({
  value,
  onChange,
  autoDisableOnOutOfStock,
  onAutoDisableChange,
  salePrice,
  disabled,
}: ProductRecipeEditorProps) {
  const inventoryQuery = useQuery({
    queryKey: queryKeys.inventory.items(false),
    queryFn: () => api.get<InventoryItemResponse[]>(endpoints.inventory.items()),
  });

  const items = useMemo(() => inventoryQuery.data ?? [], [inventoryQuery.data]);
  const itemsById = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  const metrics = useMemo(() => {
    let cost = 0;
    let missingStock = false;
    for (const row of value) {
      const inv = itemsById.get(row.inventoryItemId);
      if (!inv) continue;
      const qty = Number(row.quantity) || 0;
      cost += qty * Number(inv.unitCost || 0);
      if (Number(inv.stock) < qty) {
        missingStock = true;
      }
    }
    const profit = salePrice - cost;
    const margin = salePrice > 0 && value.length > 0 ? (profit / salePrice) * 100 : null;
    return { cost, profit, margin, missingStock };
  }, [value, itemsById, salePrice]);

  function addIngredient() {
    const used = new Set(value.map((r) => r.inventoryItemId));
    const candidate = items.find((it) => !used.has(it.id)) ?? items[0];
    if (!candidate) return;
    onChange([...value, { inventoryItemId: candidate.id, quantity: 1 }]);
  }

  function updateRow(idx: number, patch: Partial<RecipeIngredientInput>) {
    onChange(value.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  }

  function removeRow(idx: number) {
    onChange(value.filter((_, i) => i !== idx));
  }

  return (
    <div className="space-y-3 rounded-xl border border-border/70 bg-muted/20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ChefHatIcon className="size-4 text-brand" />
          <div>
            <p className="text-xs font-bold text-foreground">Receta / Escandallo (Inventario)</p>
            <p className="text-[11px] text-muted-foreground">
              Descuenta insumos automáticamente al vender y calcula utilidad real.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || items.length === 0}
          onClick={addIngredient}
          className="h-7 gap-1 text-xs"
        >
          <PlusIcon className="size-3.5" />
          Agregar insumo
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Aún no tienes insumos registrados en el módulo de Inventario. Crea tus insumos primero para armar recetas.
        </p>
      ) : value.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Sin receta configurada (opcional). Agrega insumos para medir tu margen bruto y descontar stock.
        </p>
      ) : (
        <div className="space-y-2">
          {value.map((row, idx) => {
            const inv = itemsById.get(row.inventoryItemId);
            const lineCost = (Number(row.quantity) || 0) * Number(inv?.unitCost ?? 0);
            return (
              <div
                key={`${row.inventoryItemId}-${idx}`}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 bg-background p-2"
              >
                <select
                  aria-label={`Insumo ${idx + 1}`}
                  disabled={disabled}
                  value={row.inventoryItemId}
                  onChange={(e) => updateRow(idx, { inventoryItemId: e.target.value })}
                  className="h-8 flex-1 min-w-[140px] rounded-md border border-input bg-background px-2 text-xs"
                >
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.unit} · stock: {it.stock})
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    min="0.001"
                    step="0.01"
                    aria-label={`Cantidad de insumo ${idx + 1}`}
                    disabled={disabled}
                    value={row.quantity}
                    onChange={(e) =>
                      updateRow(idx, { quantity: Math.max(0.001, Number(e.target.value) || 0) })
                    }
                    className="h-8 w-20 font-mono text-xs"
                  />
                  <span className="text-[11px] text-muted-foreground w-8 truncate">
                    {inv?.unit ?? ""}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-muted-foreground w-16 text-right">
                  {formatCurrency(lineCost)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  disabled={disabled}
                  onClick={() => removeRow(idx)}
                  aria-label="Quitar insumo"
                >
                  <Trash2Icon className="size-3.5 text-destructive" />
                </Button>
              </div>
            );
          })}

          {/* Resumen de costo y margen en vivo */}
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-border/60 bg-background/80 p-2.5 text-center">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Costo receta</p>
              <p className="font-mono text-xs font-bold">{formatCurrency(metrics.cost)}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Utilidad</p>
              <p
                className={`font-mono text-xs font-bold ${
                  metrics.profit >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"
                }`}
              >
                {formatCurrency(metrics.profit)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Margen</p>
              <p className="font-mono text-xs font-bold text-brand">
                {metrics.margin !== null ? `${metrics.margin.toFixed(1)}%` : "—"}
              </p>
            </div>
          </div>

          <label className="flex items-start gap-2 rounded-lg border border-border/50 bg-background/60 p-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              disabled={disabled}
              checked={autoDisableOnOutOfStock}
              onChange={(e) => onAutoDisableChange(e.target.checked)}
              className="mt-0.5 size-4 rounded accent-brand"
            />
            <span className="space-y-0.5">
              <strong className="block text-foreground">
                Auto-Agotado (86&apos;d) en Menú QR y Micro-sitio
              </strong>
              <span className="block text-[11px] text-muted-foreground">
                Si algún insumo de la receta tiene stock insuficiente, muestra el platillo como &ldquo;Agotado&rdquo; automáticamente.
              </span>
            </span>
          </label>

          {autoDisableOnOutOfStock && metrics.missingStock && (
            <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              <AlertTriangleIcon className="size-3.5 shrink-0" />
              Aviso: actualmente falta stock de al menos un insumo; este platillo aparecerá como Agotado.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
