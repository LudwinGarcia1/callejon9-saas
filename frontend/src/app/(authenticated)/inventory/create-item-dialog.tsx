"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/shared/field-error";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import type { CreateInventoryItemRequest, InventoryItemResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const UNIT_PRESETS = ["kg", "g", "litro", "ml", "pieza", "caja", "paquete"];

/**
 * Alta de insumo con chips rapidos de unidad y stock inicial opcional
 * (registrado automaticamente como movimiento IN en el backend).
 */
export function CreateItemDialog() {
  const [open, setOpen] = useState(false);
  const [unit, setUnit] = useState("");
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (payload: CreateInventoryItemRequest) =>
      api.post<InventoryItemResponse>(endpoints.inventory.createItem(), payload),
    onSuccess: (item) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items(true) });
      queryClient.invalidateQueries({ queryKey: ["inventory", "movements"] });
      toast.success(`Insumo "${item.name}" creado.`);
      setUnit("");
      setOpen(false);
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    createMutation.mutate({
      name: String(formData.get("name") ?? ""),
      unit: unit.trim() || String(formData.get("unit") ?? ""),
      minStock: optionalNumber(formData.get("minStock")),
      unitCost: optionalNumber(formData.get("unitCost")),
      initialStock: optionalNumber(formData.get("initialStock")),
    });
  }

  const apiError = createMutation.error instanceof ApiError ? createMutation.error : null;
  const hasFieldErrors = Boolean(apiError?.errors && Object.keys(apiError.errors).length > 0);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          createMutation.reset();
          setUnit("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="brand" className="gap-1.5 font-semibold shadow-xs">
          <PlusIcon className="size-4" />
          Nuevo insumo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Nuevo insumo</DialogTitle>
          <DialogDescription>
            La unidad queda fija en cuanto el insumo tenga movimientos, así que conviene elegirla
            con cuidado.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {apiError && !hasFieldErrors && (
            <Alert variant="destructive">
              <AlertTitle>No se pudo crear el insumo</AlertTitle>
              <AlertDescription>{apiError.message}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Nombre del insumo</Label>
            <Input
              id="name"
              name="name"
              required
              maxLength={160}
              placeholder="Ej. Queso Oaxaca, Aceite vegetal, Café en grano"
              disabled={createMutation.isPending}
            />
            <FieldError error={apiError} field="name" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="unit">Unidad de medida</Label>
            <Input
              id="unit"
              name="unit"
              required
              maxLength={20}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="kg, litro, pieza"
              disabled={createMutation.isPending}
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {UNIT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setUnit(preset)}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                    unit === preset
                      ? "border-brand bg-brand/15 font-semibold text-brand"
                      : "border-border/80 bg-muted/25 text-muted-foreground hover:border-brand/40 hover:text-foreground",
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
            <FieldError error={apiError} field="unit" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="minStock">Stock mínimo (alerta)</Label>
              <Input
                id="minStock"
                name="minStock"
                type="number"
                min={0}
                step="0.001"
                placeholder="0"
                disabled={createMutation.isPending}
              />
              <FieldError error={apiError} field="minStock" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="unitCost">Costo unitario (MXN)</Label>
              <Input
                id="unitCost"
                name="unitCost"
                type="number"
                min={0}
                step="0.01"
                placeholder="0.00"
                disabled={createMutation.isPending}
              />
              <FieldError error={apiError} field="unitCost" />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="initialStock">Stock inicial (opcional)</Label>
            <Input
              id="initialStock"
              name="initialStock"
              type="number"
              min={0}
              step="0.001"
              placeholder="0"
              disabled={createMutation.isPending}
            />
            <p className="text-xs text-muted-foreground">
              Si lo capturas, queda registrado automáticamente como una entrada en el historial.
            </p>
            <FieldError error={apiError} field="initialStock" />
          </div>

          <DialogFooter>
            <Button type="submit" variant="brand" disabled={createMutation.isPending} className="font-bold">
              {createMutation.isPending ? "Guardando…" : "Crear insumo"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function optionalNumber(raw: FormDataEntryValue | null): number | undefined {
  const trimmed = String(raw ?? "").trim();
  return trimmed === "" ? undefined : Number(trimmed);
}
