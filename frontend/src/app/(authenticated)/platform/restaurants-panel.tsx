"use client";

import { useDeferredValue, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RankedBarChart } from "@/components/charts/ranked-bar-chart";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { QueryState } from "@/components/shared/query-state";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import {
  SUBSCRIPTION_STATUS_LABELS,
  type PageResponse,
  type Plan,
  type PlatformOverview,
  type PlatformTenantSummary,
} from "@/lib/types";
import { TenantActiveBadge } from "./tenant-active-badge";
import { TenantDetailDialog } from "./tenant-detail-dialog";

const ALL = "all";
const PAGE_SIZE = 20;

/**
 * Restaurantes de la plataforma: indicadores del negocio SaaS, filtros y una
 * tabla paginada. Cada fila abre el detalle, donde estan las acciones
 * (cambiar de plan, desactivar o reactivar).
 */
export function RestaurantsPanel() {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState(ALL);
  const [plan, setPlan] = useState(ALL);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search.trim());

  const overviewQuery = useQuery({
    queryKey: queryKeys.platform.overview(),
    queryFn: () => api.get<PlatformOverview>(endpoints.platform.overview()),
  });

  const plansQuery = useQuery({
    queryKey: queryKeys.platform.plans(),
    queryFn: () => api.get<Plan[]>(endpoints.platform.plans()),
  });

  const filters = { search: deferredSearch, active, plan, page };
  const tenantsQuery = useQuery({
    queryKey: queryKeys.platform.tenants(filters),
    queryFn: () =>
      api.get<PageResponse<PlatformTenantSummary>>(endpoints.platform.tenants(), {
        search: deferredSearch || undefined,
        active: active === ALL ? undefined : active === "true",
        plan: plan === ALL ? undefined : plan,
        page,
        size: PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });

  function resetPage<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(0);
    };
  }

  const overview = overviewQuery.data;
  const tenants = tenantsQuery.data;

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Resumen de la plataforma" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {overview ? (
          <>
            <Kpi
              label="Restaurantes activos"
              value={String(overview.activeRestaurants)}
              detail={`${overview.restaurants} en total · ${overview.inactiveRestaurants} desactivados`}
            />
            <Kpi
              label="Ingreso mensual recurrente"
              value={formatCurrency(overview.monthlyRecurringRevenue)}
              detail="Suma de las suscripciones activas; las de prueba no cuentan"
            />
            <Kpi
              label="Nuevos en 30 días"
              value={String(overview.newLast30Days)}
              detail="Restaurantes dados de alta"
            />
            <Kpi
              label="En periodo de prueba"
              value={String(overview.trialing)}
              detail="Suscripciones TRIALING vigentes"
            />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-28 w-full" />)
        )}
      </section>

      {overview && overview.byPlan.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Restaurantes por plan</CardTitle>
            <CardDescription>Suscripciones vigentes en cada plan y su precio mensual.</CardDescription>
          </CardHeader>
          <CardContent>
            <RankedBarChart
              ariaLabel="Restaurantes con suscripcion vigente por plan"
              formatValue={(value) => String(Math.round(value))}
              emptyMessage="Todavía no hay restaurantes con suscripción vigente."
              rows={overview.byPlan.map((row) => ({
                key: row.code,
                label: `${row.name} · ${formatCurrency(row.priceMonthly)}/mes`,
                value: row.restaurants,
                valueLabel: `${row.restaurants} ${row.restaurants === 1 ? "restaurante" : "restaurantes"}`,
              }))}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Restaurantes</CardTitle>
          <CardDescription>Busca por nombre o identificador; abre uno para ver su uso y operarlo.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tenant-search">Buscar</Label>
              <Input
                id="tenant-search"
                type="search"
                placeholder="Nombre o identificador"
                value={search}
                onChange={(event) => resetPage(setSearch)(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tenant-active">Estado</Label>
              <Select value={active} onValueChange={resetPage(setActive)}>
                <SelectTrigger id="tenant-active" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos</SelectItem>
                  <SelectItem value="true">Activos</SelectItem>
                  <SelectItem value="false">Desactivados</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tenant-plan">Plan</Label>
              <Select value={plan} onValueChange={resetPage(setPlan)}>
                <SelectTrigger id="tenant-plan" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos</SelectItem>
                  {plansQuery.data?.map((option) => (
                    <SelectItem key={option.code} value={option.code}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <QueryState
            isLoading={tenantsQuery.isLoading}
            error={tenantsQuery.error}
            isEmpty={tenants?.content.length === 0}
            emptyMessage="Ningún restaurante coincide con los filtros."
          >
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurante</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Suscripción</TableHead>
                    <TableHead>Corte</TableHead>
                    <TableHead>Alta</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">
                      <span className="sr-only">Acciones</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tenants?.content.map((tenant) => (
                    <TableRow key={tenant.id}>
                      <TableCell>
                        <p className="font-medium">{tenant.name}</p>
                        <p className="font-mono text-[12px] text-muted-foreground">{tenant.slug}</p>
                      </TableCell>
                      <TableCell>{tenant.planName ?? "Sin plan"}</TableCell>
                      <TableCell>
                        {tenant.subscriptionStatus
                          ? SUBSCRIPTION_STATUS_LABELS[tenant.subscriptionStatus]
                          : "Sin suscripción vigente"}
                      </TableCell>
                      <TableCell className="font-mono text-[13px] tabular-nums">
                        {tenant.currentPeriodEnd ? formatShortDate(tenant.currentPeriodEnd) : "—"}
                      </TableCell>
                      <TableCell className="font-mono text-[13px] tabular-nums">
                        {formatShortDate(tenant.createdAt)}
                      </TableCell>
                      <TableCell>
                        <TenantActiveBadge active={tenant.active} />
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedId(tenant.id)}
                          aria-label={`Ver ${tenant.name}`}
                        >
                          Ver
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {tenants && (
              <PaginationBar
                page={tenants.page}
                totalPages={tenants.totalPages}
                totalElements={tenants.totalElements}
                itemLabel="restaurantes"
                onPageChange={setPage}
                isFetching={tenantsQuery.isFetching}
              />
            )}
          </QueryState>
        </CardContent>
      </Card>

      <TenantDetailDialog
        tenantId={selectedId}
        plans={plansQuery.data ?? []}
        onOpenChange={(open) => !open && setSelectedId(null)}
      />
    </div>
  );
}

function Kpi({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card className="gap-2 py-4">
      <CardContent className="flex flex-col gap-1.5 px-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-display text-[30px] leading-none tabular-nums">{value}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  );
}
