"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  FlameIcon,
  ScaleIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError } from "@/components/shared/field-error";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import {
  MOVEMENT_TYPE_LABELS,
  type InventoryItemResponse,
  type InventoryMovementType,
  type RegisterMovementRequest,
  type RegisteredMovementResponse,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface RegisterMovementDialogProps {
  item: InventoryItemResponse | null;
  initialType?: InventoryMovementType;
  onOpenChange: (open: boolean) => void;
}

const MOVEMENT_OPTIONS: {
  id: InventoryMovementType;
  label: string;
  hint: string;
  icon: typeof ArrowDownLeftIcon;
  activeClass: string;
}[] = [
  {
    id: "IN",
    label: "Entrada",
    hint: "Compra o resurtido",
    icon: ArrowDownLeftIcon,
    activeClass:
      "border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shadow-xs",
  },
  {
    id: "OUT",
    label: "Salida",
    hint: "Consumo operativo",
    icon: ArrowUpRightIcon,
    activeClass:
      "border-amber-500/60 bg-amber-500/15 text-amber-700 dark:text-amber-300 shadow-xs",
  },
  {
    id: "WASTE",
    label: "Merma",
    hint: "Desperdicio / daño",
    icon: FlameIcon,
    activeClass:
      "border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300 shadow-xs",
  },
  {
    id: "ADJUSTMENT",
    label: "Ajuste físico",
    hint: "Conteo real en bodega",
    icon: ScaleIcon,
    activeClass:
      "border-indigo-500/60 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 shadow-xs",
  },
];

const QUICK_QTY_PRESETS = [1, 5, 10, 25];

/**
 * Registro de un movimiento de inventario con selector visual de tipo y
 * previsualizacion en vivo del stock resultante.
 */
export function RegisterMovementDialog({
  item,
  initialType = "IN",
  onOpenChange,
}: RegisterMovementDialogProps) {
  const queryClient = useQueryClient();
  const [movementType, setMovementType] = useState<InventoryMovementType>(initialType);
  const [quantity, setQuantity] = useState("");
  const [countedStock, setCountedStock] = useState("");

  const isAdjustment = movementType === "ADJUSTMENT";
  const requiresReason = movementType === "WASTE";

  const registerMutation = useMutation({
    mutationFn: (payload: RegisterMovementRequest) =>
      api.post<RegisteredMovementResponse>(endpoints.inventory.registerMovement(), payload),
    onSuccess: (movement) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items(true) });
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items() });
      queryClient.invalidateQueries({ queryKey: ["inventory", "movements"] });
      toast.success(
        `Movimiento registrado: ${MOVEMENT_TYPE_LABELS[movement.movementType].toLowerCase()}` +
          ` de ${movement.quantity} ${item?.unit ?? ""}.`,
      );
      close();
    },
  });

  function close() {
    registerMutation.reset();
    setMovementType(initialType);
    setQuantity("");
    setCountedStock("");
    onOpenChange(false);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!item) return;
    const formData = new FormData(event.currentTarget);
    const reason = String(formData.get("reason") ?? "").trim();

    registerMutation.mutate({
      inventoryItemId: item.id,
      movementType,
      quantity: isAdjustment ? undefined : Number(quantity),
      countedStock: isAdjustment ? Number(countedStock) : undefined,
      reason: reason === "" ? undefined : reason,
    });
  }

  const apiError = registerMutation.error instanceof ApiError ? registerMutation.error : null;
  const hasFieldErrors = Boolean(apiError?.errors && Object.keys(apiError.errors).length > 0);

  // Calculo en vivo del stock resultante estimado
  const estimatedResult = (() => {
    if (!item) return null;
    if (isAdjustment) {
      if (countedStock.trim() === "") return null;
      const next = Number(countedStock);
      if (!Number.isFinite(next) || next < 0) return null;
      return { next, delta: next - item.stock };
    }
    if (quantity.trim() === "") return null;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return null;
    const delta = movementType === "IN" ? qty : -qty;
    return { next: item.stock + delta, delta };
  })();

  return (
    <Dialog
      open={item !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) close();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Registrar movimiento</DialogTitle>
          <DialogDescription>
            {item ? (
              <span>
                <strong className="text-foreground">{item.name}</strong> · Existencia actual:{" "}
                <strong className="font-mono text-foreground">
                  {item.stock} {item.unit}
                </strong>
                {item.minStock > 0 ? ` (mín. ${item.minStock} ${item.unit})` : ""}
              </span>
            ) : (
              ""
            )}
          </DialogDescription>
        </DialogHeader>

        {item && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {apiError && !hasFieldErrors && (
              <Alert variant="destructive">
                <AlertTitle>No se pudo registrar el movimiento</AlertTitle>
                <AlertDescription>{apiError.message}</AlertDescription>
              </Alert>
            )}

            {/* Selector visual de 4 tipos */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Tipo de movimiento</Label>
              <div className="grid grid-cols-2 gap-2">
                {MOVEMENT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = movementType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={registerMutation.isPending}
                      aria-pressed={active}
                      onClick={() => setMovementType(opt.id)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all active:scale-[0.98]",
                        active
                          ? opt.activeClass
                          : "border-border/80 bg-muted/20 text-muted-foreground hover:border-brand/40 hover:text-foreground",
                      )}
                    >
                      <Icon className="size-4 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight">{opt.label}</p>
                        <p className="truncate text-[10px] opacity-80">{opt.hint}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cantidad o Conteo fisico */}
            {isAdjustment ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="countedStock">Conteo físico real ({item.unit})</Label>
                <Input
                  id="countedStock"
                  name="countedStock"
                  type="number"
                  min={0}
                  step="0.001"
                  required
                  placeholder={String(item.stock)}
                  value={countedStock}
                  onChange={(event) => setCountedStock(event.target.value)}
                  disabled={registerMutation.isPending}
                  className="font-mono text-base font-bold"
                />
                <p className="text-[11px] text-muted-foreground">
                  Captura la existencia física real; el servidor ajustará la diferencia exacta.
                </p>
                <FieldError error={apiError} field="countedStock" />
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="quantity">Cantidad ({item.unit})</Label>
                <Input
                  id="quantity"
                  name="quantity"
                  type="number"
                  min={0.001}
                  step="0.001"
                  required
                  placeholder="0"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  disabled={registerMutation.isPending}
                  className="font-mono text-base font-bold"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {QUICK_QTY_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuantity(String(preset))}
                      className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-1 font-mono text-[11px] font-semibold text-muted-foreground transition-colors hover:border-brand/50 hover:text-foreground"
                    >
                      +{preset} {item.unit}
                    </button>
                  ))}
                </div>
                <FieldError error={apiError} field="quantity" />
              </div>
            )}

            {/* Previsualizacion en vivo del stock resultante */}
            {estimatedResult && (
              <div
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold",
                  estimatedResult.next < 0
                    ? "border-rose-500/40 bg-rose-500/12 text-rose-700 dark:text-rose-300"
                    : estimatedResult.delta >= 0
                    ? "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300",
                )}
              >
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <span>
                    {item.stock} {item.unit}
                  </span>
                  <ArrowRightIcon className="size-3.5" />
                  <strong className="text-sm">
                    {Number(estimatedResult.next.toFixed(3))} {item.unit}
                  </strong>
                </span>
                <span className="font-mono text-[11px]">
                  ({estimatedResult.delta > 0 ? "+" : ""}
                  {Number(estimatedResult.delta.toFixed(3))} {item.unit})
                </span>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reason">
                {requiresReason ? "Motivo obligatorio de merma" : "Motivo u observaciones (opcional)"}
              </Label>
              <Textarea
                id="reason"
                name="reason"
                maxLength={150}
                rows={2}
                required={requiresReason}
                placeholder={
                  requiresReason
                    ? "Ej. Producto caducado, se echó a perder, derrame en cocina..."
                    : "Ej. Compra en central de abastos, factura #412..."
                }
                disabled={registerMutation.isPending}
              />
              <FieldError error={apiError} field="reason" />
            </div>

            <DialogFooter>
              <Button
                type="submit"
                variant="brand"
                disabled={registerMutation.isPending}
                className="w-full sm:w-auto font-bold"
              >
                {registerMutation.isPending ? "Guardando…" : "Registrar movimiento"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
