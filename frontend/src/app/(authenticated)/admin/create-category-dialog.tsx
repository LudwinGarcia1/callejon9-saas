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
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/shared/field-error";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { CATEGORY_SCHEDULE_PRESETS } from "@/lib/menu-schedule";
import { queryKeys } from "@/lib/query-keys";
import type { CategoryResponse, CreateCategoryRequest, PrepStation } from "@/lib/types";
import { cn } from "@/lib/utils";

const PREP_STATION_OPTIONS: { id: PrepStation; label: string; emoji: string }[] = [
  { id: "KITCHEN", label: "Cocina", emoji: "🍳" },
  { id: "BAR", label: "Barra", emoji: "🍹" },
  { id: "DESSERTS", label: "Postres", emoji: "🍰" },
  { id: "GRILL", label: "Parrilla", emoji: "🔥" },
];

export function CreateCategoryDialog() {
  const [open, setOpen] = useState(false);
  const [availableFrom, setAvailableFrom] = useState("");
  const [availableUntil, setAvailableUntil] = useState("");
  const [prepStation, setPrepStation] = useState<PrepStation>("KITCHEN");
  const queryClient = useQueryClient();

  const createMutation = useMutation({
    mutationFn: (payload: CreateCategoryRequest) =>
      api.post<CategoryResponse>(endpoints.categories.create(), payload),
    onSuccess: (category) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all() });
      toast.success(`Categoría "${category.name}" creada.`);
      setAvailableFrom("");
      setAvailableUntil("");
      setPrepStation("KITCHEN");
      setOpen(false);
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const sortOrderRaw = String(formData.get("sortOrder") ?? "").trim();
    const nameEn = String(formData.get("nameEn") ?? "").trim();

    createMutation.mutate({
      name: String(formData.get("name") ?? ""),
      sortOrder: sortOrderRaw === "" ? undefined : Number(sortOrderRaw),
      availableFrom: availableFrom.trim() || null,
      availableUntil: availableUntil.trim() || null,
      nameEn: nameEn || null,
      prepStation,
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
          setAvailableFrom("");
          setAvailableUntil("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>Nueva categoría</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nueva categoría</DialogTitle>
          <DialogDescription>
            Agrupa los productos del menú y opcionalmente define en qué horario se destaca.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {apiError && !hasFieldErrors && (
            <Alert variant="destructive">
              <AlertTitle>No se pudo crear la categoría</AlertTitle>
              <AlertDescription>{apiError.message}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Nombre</Label>
            <Input
              id="name"
              name="name"
              required
              maxLength={120}
              disabled={createMutation.isPending}
            />
            <FieldError error={apiError} field="name" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="create-category-nameEn">Nombre en inglés (opcional · ES/EN)</Label>
            <Input
              id="create-category-nameEn"
              name="nameEn"
              maxLength={120}
              placeholder="e.g. Starters, Main Courses, Drinks"
              disabled={createMutation.isPending}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Estación de preparación (KDS)</Label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {PREP_STATION_OPTIONS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  disabled={createMutation.isPending}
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
            <Label htmlFor="sortOrder">Orden (opcional)</Label>
            <Input
              id="sortOrder"
              name="sortOrder"
              type="number"
              min={0}
              disabled={createMutation.isPending}
            />
            <FieldError error={apiError} field="sortOrder" />
          </div>

          {/* Franja horaria (Menú dinámico) */}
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
                    disabled={createMutation.isPending}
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
                <Label htmlFor="create-category-from" className="text-[11px] text-muted-foreground">
                  Desde
                </Label>
                <Input
                  id="create-category-from"
                  type="time"
                  value={availableFrom}
                  onChange={(e) => setAvailableFrom(e.target.value)}
                  disabled={createMutation.isPending}
                  className="h-9 font-mono text-xs"
                />
                <FieldError error={apiError} field="availableFrom" />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="create-category-until" className="text-[11px] text-muted-foreground">
                  Hasta
                </Label>
                <Input
                  id="create-category-until"
                  type="time"
                  value={availableUntil}
                  onChange={(e) => setAvailableUntil(e.target.value)}
                  disabled={createMutation.isPending}
                  className="h-9 font-mono text-xs"
                />
                <FieldError error={apiError} field="availableUntil" />
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Déjalo vacío para que la categoría esté disponible todo el día.
            </p>
          </div>

          <DialogFooter>
            <Button type="submit" size="lg" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Guardando…" : "Crear categoría"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
