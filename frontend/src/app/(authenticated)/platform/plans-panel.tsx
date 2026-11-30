"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Money } from "@/components/shared/money";
import { QueryState } from "@/components/shared/query-state";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import type { Plan, PlanRequest } from "@/lib/types";

/** `null`: dialogo cerrado; `"new"`: alta; un plan: edicion. */
type Editing = Plan | "new" | null;

/**
 * Catalogo de planes. Se crean y se editan; no se borran, porque el historial
 * de suscripciones apunta a ellos. El codigo no cambia despues del alta.
 */
export function PlansPanel() {
  const [editing, setEditing] = useState<Editing>(null);
  const plansQuery = useQuery({
    queryKey: queryKeys.platform.plans(),
    queryFn: () => api.get<Plan[]>(endpoints.platform.plans()),
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Precio y límites de cada plan. Bajar un límite no le quita nada a un restaurante que ya lo supera, pero ya no
          podrá agregar más usuarios o mesas.
        </p>
        <Button onClick={() => setEditing("new")}>Nuevo plan</Button>
      </div>

      <QueryState
        isLoading={plansQuery.isLoading}
        error={plansQuery.error}
        isEmpty={plansQuery.data?.length === 0}
        emptyMessage="Todavía no hay planes registrados."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plansQuery.data?.map((plan) => (
            <Card key={plan.code}>
              <CardHeader>
                <CardDescription className="eyebrow">{plan.code}</CardDescription>
                <CardTitle>{plan.name}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <p>
                  <Money amount={plan.priceMonthly} className="font-display text-[34px]" />
                  <span className="text-sm text-muted-foreground"> / mes</span>
                </p>
                <p className="text-sm text-muted-foreground">Hasta {plan.maxUsers} usuarios</p>
                <p className="text-sm text-muted-foreground">Hasta {plan.maxTables} mesas</p>
                <p className="text-sm">
                  {plan.restaurants} {plan.restaurants === 1 ? "restaurante" : "restaurantes"} con este plan
                </p>
              </CardContent>
              <CardFooter>
                <Button variant="outline" size="sm" onClick={() => setEditing(plan)}>
                  Editar
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      </QueryState>

      <PlanDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function PlanDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const queryClient = useQueryClient();
  const isNew = editing === "new";
  const plan = editing !== null && editing !== "new" ? editing : null;

  const mutation = useMutation({
    mutationFn: (payload: PlanRequest & { code?: string }) =>
      plan
        ? api.put<Plan>(endpoints.platform.plan(plan.code), payload)
        : api.post<Plan>(endpoints.platform.plans(), payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.platform.plans() });
      queryClient.invalidateQueries({ queryKey: queryKeys.platform.overview() });
      queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenantsAll() });
      toast.success(isNew ? `Plan ${saved.name} creado.` : `Plan ${saved.name} actualizado.`);
      onClose();
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    mutation.mutate({
      ...(isNew ? { code: String(data.get("code") ?? "").trim().toUpperCase() } : {}),
      name: String(data.get("name") ?? ""),
      priceMonthly: Number(data.get("priceMonthly")),
      maxUsers: Number(data.get("maxUsers")),
      maxTables: Number(data.get("maxTables")),
    });
  }

  const apiError = mutation.error instanceof ApiError ? mutation.error : null;
  const hasFieldErrors = Boolean(apiError?.errors && Object.keys(apiError.errors).length > 0);

  return (
    <Dialog
      open={editing !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          mutation.reset();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isNew ? "Nuevo plan" : `Editar ${plan?.name ?? "plan"}`}</DialogTitle>
          <DialogDescription>
            {isNew
              ? "El código identifica al plan en el alta de restaurantes y no se puede cambiar después."
              : plan && plan.restaurants > 0
                ? `${plan.restaurants} ${plan.restaurants === 1 ? "restaurante tiene" : "restaurantes tienen"} este plan: el cambio les aplica de inmediato.`
                : "Ningún restaurante tiene este plan todavía."}
          </DialogDescription>
        </DialogHeader>
        {editing !== null && (
          <form key={plan?.code ?? "new"} onSubmit={handleSubmit} className="flex flex-col gap-4">
            {apiError && !hasFieldErrors && (
              <Alert variant="destructive">
                <AlertTitle>No se pudo guardar el plan</AlertTitle>
                <AlertDescription>{apiError.message}</AlertDescription>
              </Alert>
            )}
            {isNew && (
              <PlanField label="Código" name="code" error={apiError}>
                <Input
                  id="plan-code"
                  name="code"
                  required
                  maxLength={40}
                  pattern="[A-Za-z][A-Za-z0-9_]{1,39}"
                  placeholder="EMPRESARIAL"
                  className="font-mono uppercase"
                  disabled={mutation.isPending}
                />
              </PlanField>
            )}
            <PlanField label="Nombre" name="name" error={apiError}>
              <Input
                id="plan-name"
                name="name"
                required
                maxLength={120}
                defaultValue={plan?.name}
                disabled={mutation.isPending}
              />
            </PlanField>
            <PlanField label="Precio mensual (MXN)" name="priceMonthly" error={apiError}>
              <Input
                id="plan-priceMonthly"
                name="priceMonthly"
                type="number"
                min={0}
                step="0.01"
                required
                defaultValue={plan?.priceMonthly}
                disabled={mutation.isPending}
              />
            </PlanField>
            <div className="grid grid-cols-2 gap-3">
              <PlanField label="Máximo de usuarios" name="maxUsers" error={apiError}>
                <Input
                  id="plan-maxUsers"
                  name="maxUsers"
                  type="number"
                  min={1}
                  max={10000}
                  required
                  defaultValue={plan?.maxUsers}
                  disabled={mutation.isPending}
                />
              </PlanField>
              <PlanField label="Máximo de mesas" name="maxTables" error={apiError}>
                <Input
                  id="plan-maxTables"
                  name="maxTables"
                  type="number"
                  min={1}
                  max={10000}
                  required
                  defaultValue={plan?.maxTables}
                  disabled={mutation.isPending}
                />
              </PlanField>
            </div>
            <DialogFooter>
              <Button type="submit" size="lg" disabled={mutation.isPending}>
                {mutation.isPending ? "Guardando…" : isNew ? "Crear plan" : "Guardar cambios"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PlanField({
  label,
  name,
  error,
  children,
}: {
  label: string;
  name: string;
  error: ApiError | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`plan-${name}`}>{label}</Label>
      {children}
      <FieldError error={error} field={name} />
    </div>
  );
}
