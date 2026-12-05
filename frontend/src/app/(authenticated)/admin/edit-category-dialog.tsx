"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClockIcon } from "lucide-react";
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
import { FieldError } from "@/components/shared/field-error";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { CATEGORY_SCHEDULE_PRESETS } from "@/lib/menu-schedule";
import { queryKeys } from "@/lib/query-keys";
import type { CategoryResponse, PrepStation, UpdateCategoryRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

const PREP_STATION_OPTIONS: { id: PrepStation; label: string; emoji: string }[] = [
  { id: "KITCHEN", label: "Cocina", emoji: "🍳" },
  { id: "BAR", label: "Barra", emoji: "🍹" },
  { id: "DESSERTS", label: "Postres", emoji: "🍰" },
  { id: "GRILL", label: "Parrilla", emoji: "🔥" },
];

interface EditCategoryDialogProps {
  /** Categoría a editar, o null si el dialogo esta cerrado. */
  category: CategoryResponse | null;
  onOpenChange: (open: boolean) => void;
}

/** Dialogo para corregir el nombre, el orden o la franja horaria de una categoría ya existente. */
export function EditCategoryDialog({ category, onOpenChange }: EditCategoryDialogProps) {
  const queryClient = useQueryClient();
  const [availableFrom, setAvailableFrom] = useState(category?.availableFrom ?? "");
  const [availableUntil, setAvailableUntil] = useState(category?.availableUntil ?? "");
  const [prepStation, setPrepStation] = useState<PrepStation>(category?.prepStation ?? "KITCHEN");

  const updateMutation = useMutation({
    mutationFn: (payload: UpdateCategoryRequest) => {
      if (!category) {
        throw new Error("No hay categoría seleccionada.");
      }
      return api.put<CategoryResponse>(endpoints.categories.update(category.id), payload);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all() });
      toast.success(`Categoría "${updated.name}" actualizada.`);
      onOpenChange(false);
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "No se pudo actualizar la categoría.";
      toast.error(message);
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    const nameEn = String(formData.get("nameEn") ?? "").trim();

    updateMutation.mutate({
      name: String(formData.get("name") ?? ""),
      sortOrder: Number(formData.get("sortOrder")),
      availableFrom: availableFrom.trim() || null,
      availableUntil: availableUntil.trim() || null,
      nameEn,
      prepStation,
    });
  }

  const apiError = updateMutation.error instanceof ApiError ? updateMutation.error : null;
  const hasFieldErrors = Boolean(apiError?.errors && Object.keys(apiError.errors).length > 0);

  return (
    <Dialog
      open={category !== null}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen);
        if (!nextOpen) {
          updateMutation.reset();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar categoría</DialogTitle>
          <DialogDescription>
            Corrige el nombre, el orden o la franja horaria de disponibilidad.
          </DialogDescription>
        </DialogHeader>
        {category && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {apiError && !hasFieldErrors && (
              <Alert variant="destructive">
                <AlertTitle>No se pudo actualizar la categoría</AlertTitle>
                <AlertDescription>{apiError.message}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-category-name">Nombre</Label>
              <Input
                id="edit-category-name"
                name="name"
                required
                maxLength={120}
                defaultValue={category.name}
                disabled={updateMutation.isPending}
              />
              <FieldError error={apiError} field="name" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-category-nameEn">Nombre en inglés (opcional · ES/EN)</Label>
              <Input
                id="edit-category-nameEn"
                name="nameEn"
                maxLength={120}
                defaultValue={category.nameEn ?? ""}
                placeholder="e.g. Starters, Main Courses, Drinks"
                disabled={updateMutation.isPending}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>Estación de preparación (KDS)</Label>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {PREP_STATION_OPTIONS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() => setPrepStation(st.id)}
                    aria-pressed={prepStation === st.id}
                    className={cn(
                      "rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all",
                      prepStation === st.id
                        ? "border-brand bg-brand/15 text-brand"
                        : "border-border bg-background text-muted-foreground hover:border-brand/40",
                    )}
                  >
                    {st.emoji} {st.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-category-sortOrder">Orden</Label>
              <Input
                id="edit-category-sortOrder"
                name="sortOrder"
                type="number"
                min={0}
                required
                defaultValue={category.sortOrder}
                disabled={updateMutation.isPending}
              />
              <FieldError error={apiError} field="sortOrder" />
            </div>

            <div className="space-y-2.5 rounded-xl border border-border/80 bg-muted/20 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <ClockIcon className="size-3.5 text-brand" />
                Franja horaria del menú (opcional)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_SCHEDULE_PRESETS.map((preset) => {
                  const isSelected =
                    (preset.availableFrom ?? "") === availableFrom &&
                    (preset.availableUntil ?? "") === availableUntil;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={updateMutation.isPending}
                      onClick={() => {
                        setAvailableFrom(preset.availableFrom ?? "");
                        setAvailableUntil(preset.availableUntil ?? "");
                      }}
                      className={cn(
                        "rounded-lg border px-2 py-1 text-[11px] font-semibold transition-all",
                        isSelected
                          ? "border-brand bg-brand/15 text-brand"
                          : "border-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {preset.emoji} {preset.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="edit-category-from" className="text-[11px] text-muted-foreground">
                    Desde
                  </Label>
                  <Input
                    id="edit-category-from"
                    type="time"
                    value={availableFrom}
                    onChange={(e) => setAvailableFrom(e.target.value)}
                    disabled={updateMutation.isPending}
                    className="h-9 font-mono text-xs"
                  />
                  <FieldError error={apiError} field="availableFrom" />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="edit-category-until" className="text-[11px] text-muted-foreground">
                    Hasta
                  </Label>
                  <Input
                    id="edit-category-until"
                    type="time"
                    value={availableUntil}
                    onChange={(e) => setAvailableUntil(e.target.value)}
                    disabled={updateMutation.isPending}
                    className="h-9 font-mono text-xs"
                  />
                  <FieldError error={apiError} field="availableUntil" />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="submit" size="lg" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? "Guardando…" : "Guardar cambios"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
