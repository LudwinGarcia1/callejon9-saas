"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { QueryState } from "@/components/shared/query-state";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { SUBSCRIPTION_STATUS_LABELS, type Plan, type PlatformTenantDetail } from "@/lib/types";
import { TenantActiveBadge } from "./tenant-active-badge";

interface TenantDetailDialogProps {
  tenantId: string | null;
  plans: Plan[];
  onOpenChange: (open: boolean) => void;
}

type PendingAction = "deactivate" | "activate" | "plan" | null;

/**
 * Detalle de un restaurante para el super administrador: plan, uso contra sus
 * limites, historial de suscripciones y las dos acciones administrativas.
 * Ambas piden una confirmacion explicita porque afectan a un restaurante en
 * operacion: desactivar cierra todas sus sesiones al instante.
 */
export function TenantDetailDialog({ tenantId, plans, onOpenChange }: TenantDetailDialogProps) {
  const queryClient = useQueryClient();
  const [targetPlan, setTargetPlan] = useState<string>("");
  const [pending, setPending] = useState<PendingAction>(null);

  const detailQuery = useQuery({
    queryKey: queryKeys.platform.tenant(tenantId ?? ""),
    queryFn: () => api.get<PlatformTenantDetail>(endpoints.platform.tenant(tenantId ?? "")),
    enabled: tenantId !== null,
  });

  function afterChange(updated: PlatformTenantDetail, message: string) {
    queryClient.setQueryData(queryKeys.platform.tenant(updated.summary.id), updated);
    queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenantsAll() });
    queryClient.invalidateQueries({ queryKey: queryKeys.platform.overview() });
    queryClient.invalidateQueries({ queryKey: queryKeys.platform.plans() });
    setPending(null);
    setTargetPlan("");
    toast.success(message);
  }

  const statusMutation = useMutation({
    mutationFn: (active: boolean) =>
      api.patch<PlatformTenantDetail>(endpoints.platform.tenantStatus(tenantId ?? ""), { active }),
    onSuccess: (updated) =>
      afterChange(
        updated,
        updated.summary.active
          ? `${updated.summary.name} está activo de nuevo.`
          : `${updated.summary.name} quedó desactivado y sus sesiones se cerraron.`,
      ),
  });

  const planMutation = useMutation({
    mutationFn: (planCode: string) =>
      api.put<PlatformTenantDetail>(endpoints.platform.tenantPlan(tenantId ?? ""), { planCode }),
    onSuccess: (updated) =>
      afterChange(updated, `${updated.summary.name} ahora tiene el plan ${updated.summary.planName}.`),
  });

  const detail = detailQuery.data;
  const summary = detail?.summary;
  const actionError = [statusMutation.error, planMutation.error].find(
    (error): error is ApiError => error instanceof ApiError,
  );
  const isBusy = statusMutation.isPending || planMutation.isPending;
  const selectablePlans = plans.filter((plan) => plan.code !== summary?.planCode);
  const selectedPlan = plans.find((plan) => plan.code === targetPlan);

  function close(open: boolean) {
    onOpenChange(open);
    if (!open) {
      setPending(null);
      setTargetPlan("");
      statusMutation.reset();
      planMutation.reset();
    }
  }

  return (
    <Dialog open={tenantId !== null} onOpenChange={close}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{summary?.name ?? "Restaurante"}</DialogTitle>
          <DialogDescription>
            {summary ? (
              <span className="font-mono text-[12px]">{summary.slug}</span>
            ) : (
              "Cargando el detalle del restaurante."
            )}
          </DialogDescription>
        </DialogHeader>

        <QueryState isLoading={detailQuery.isLoading} error={detailQuery.error}>
          {detail && summary && (
            <div className="flex flex-col gap-5">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                <Field label="Estado">
                  <TenantActiveBadge active={summary.active} />
                </Field>
                <Field label="Plan">
                  {summary.planName
                    ? `${summary.planName} · ${formatCurrency(summary.priceMonthly ?? 0)}/mes`
                    : "Sin plan vigente"}
                </Field>
                <Field label="Suscripción">
                  {summary.subscriptionStatus
                    ? SUBSCRIPTION_STATUS_LABELS[summary.subscriptionStatus]
                    : "Sin suscripción vigente"}
                </Field>
                <Field label="Corte del periodo">
                  {summary.currentPeriodEnd ? formatShortDate(summary.currentPeriodEnd) : "—"}
                </Field>
                <Field label="Alta">{formatShortDate(summary.createdAt)}</Field>
                <Field label="Zona horaria">{detail.timezone}</Field>
              </dl>

              <section aria-label="Uso del plan" className="flex flex-col gap-3">
                <p className="eyebrow">Uso del plan</p>
                <UsageBar label="Usuarios" used={detail.usage.users} max={detail.usage.maxUsers} />
                <UsageBar label="Mesas activas" used={detail.usage.tables} max={detail.usage.maxTables} />
              </section>

              <Separator />

              <section aria-label="Cambiar de plan" className="flex flex-col gap-3">
                <p className="eyebrow">Cambiar de plan</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Label htmlFor="target-plan">Plan nuevo</Label>
                    <Select
                      value={targetPlan}
                      onValueChange={(value) => {
                        setTargetPlan(value);
                        setPending(null);
                      }}
                      disabled={isBusy || selectablePlans.length === 0}
                    >
                      <SelectTrigger id="target-plan" className="w-full">
                        <SelectValue placeholder="Elige un plan" />
                      </SelectTrigger>
                      <SelectContent>
                        {selectablePlans.map((plan) => (
                          <SelectItem key={plan.code} value={plan.code}>
                            {plan.name} · {formatCurrency(plan.priceMonthly)}/mes · {plan.maxUsers} usuarios ·{" "}
                            {plan.maxTables} mesas
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    variant="outline"
                    disabled={!targetPlan || isBusy}
                    onClick={() => setPending("plan")}
                  >
                    Cambiar plan
                  </Button>
                </div>
                {pending === "plan" && selectedPlan && (
                  <Confirm
                    title={`¿Mover a ${summary.name} al plan ${selectedPlan.name}?`}
                    description="La suscripción vigente se cierra y se abre otra con el plan nuevo; el corte del periodo se conserva. Si el uso actual no cabe en el plan, el cambio se rechaza."
                    confirmLabel="Confirmar cambio"
                    isPending={planMutation.isPending}
                    onConfirm={() => planMutation.mutate(selectedPlan.code)}
                    onCancel={() => setPending(null)}
                  />
                )}
              </section>

              <Separator />

              <section aria-label="Acceso del restaurante" className="flex flex-col gap-3">
                <p className="eyebrow">Acceso</p>
                {summary.active ? (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Desactivar bloquea el acceso de todo el personal y cierra sus sesiones abiertas. Los datos se
                      conservan y se puede reactivar en cualquier momento.
                    </p>
                    {pending === "deactivate" ? (
                      <Confirm
                        title={`¿Desactivar ${summary.name}?`}
                        description="Todo su personal sale de inmediato, incluidas las apps y la cocina en tiempo real."
                        confirmLabel="Desactivar restaurante"
                        destructive
                        isPending={statusMutation.isPending}
                        onConfirm={() => statusMutation.mutate(false)}
                        onCancel={() => setPending(null)}
                      />
                    ) : (
                      <Button
                        variant="destructive"
                        className="self-start"
                        disabled={isBusy}
                        onClick={() => setPending("deactivate")}
                      >
                        Desactivar restaurante
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      El restaurante está desactivado: nadie de su personal puede iniciar sesión.
                    </p>
                    {pending === "activate" ? (
                      <Confirm
                        title={`¿Reactivar ${summary.name}?`}
                        description="Su personal podrá volver a iniciar sesión con sus contraseñas de siempre."
                        confirmLabel="Reactivar restaurante"
                        isPending={statusMutation.isPending}
                        onConfirm={() => statusMutation.mutate(true)}
                        onCancel={() => setPending(null)}
                      />
                    ) : (
                      <Button className="self-start" disabled={isBusy} onClick={() => setPending("activate")}>
                        Reactivar restaurante
                      </Button>
                    )}
                  </>
                )}
              </section>

              {actionError && (
                <Alert variant="destructive">
                  <AlertTitle>No se pudo completar la acción</AlertTitle>
                  <AlertDescription>{actionError.message}</AlertDescription>
                </Alert>
              )}

              <Separator />

              <section aria-label="Historial de suscripciones" className="flex flex-col gap-2">
                <p className="eyebrow">Historial de suscripciones</p>
                <ul className="flex flex-col divide-y text-sm">
                  {detail.history.map((entry) => (
                    <li
                      key={`${entry.startedAt}-${entry.planCode}`}
                      className="flex flex-wrap justify-between gap-2 py-2"
                    >
                      <span>
                        {entry.planName ?? entry.planCode ?? "Plan eliminado"} ·{" "}
                        {SUBSCRIPTION_STATUS_LABELS[entry.status]}
                      </span>
                      <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
                        {formatShortDate(entry.startedAt)}
                        {entry.canceledAt ? ` → ${formatShortDate(entry.canceledAt)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </QueryState>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** Barra de uso contra el limite del plan. Al llegar al tope el texto lo dice, no solo el color. */
function UsageBar({ label, used, max }: { label: string; used: number; max: number }) {
  const percent = max > 0 ? Math.min(100, (used / max) * 100) : 0;
  const atLimit = max > 0 && used >= max;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-mono tabular-nums">
          {used} de {max || "—"}
          {atLimit ? " · en el límite" : ""}
        </span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={used}
      >
        <div
          className={atLimit ? "h-full bg-destructive" : "h-full bg-primary"}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function Confirm({
  title,
  description,
  confirmLabel,
  destructive = false,
  isPending,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  isPending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div role="alertdialog" aria-label={title} className="flex flex-col gap-3 rounded-md border p-3.5">
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={destructive ? "destructive" : "default"} disabled={isPending} onClick={onConfirm}>
          {isPending ? "Aplicando…" : confirmLabel}
        </Button>
        <Button variant="ghost" disabled={isPending} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
