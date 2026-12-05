"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArmchairIcon,
  CalendarClockIcon,
  ExternalLinkIcon,
  FolderKanbanIcon,
  GiftIcon,
  LayoutGridIcon,
  ListIcon,
  MailIcon,
  PencilIcon,
  ReceiptIcon,
  SearchIcon,
  ShieldCheckIcon,
  StoreIcon,
  TrendingUpIcon,
  TrophyIcon,
  UsersIcon,
  UtensilsCrossedIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScreenMetric, ScreenShell } from "@/components/layout/screen-shell";
import { Money } from "@/components/shared/money";
import { QueryState } from "@/components/shared/query-state";
import { ReservationsManager } from "@/components/shared/reservations-manager";
import { StatusBadge } from "@/components/shared/status-badge";
import { useSession } from "@/hooks/use-session";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { getCategoryEmoji, getFoodVisual } from "@/lib/food-images";
import { todayIsoDate } from "@/lib/format";
import { formatCategoryWindow } from "@/lib/menu-schedule";
import { queryKeys } from "@/lib/query-keys";
import { monogramOf } from "@/lib/tenant-theme";
import {
  USER_ROLE_LABELS,
  type AnalyticsResponse,
  type CategoryResponse,
  type ProductResponse,
  type SalesHistoryResponse,
  type TableResponse,
  type UpdateProductStatusRequest,
  type UpdateTableStatusRequest,
  type UpdateUserStatusRequest,
  type UserResponse,
  type UserRole,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { CreateCategoryDialog } from "./create-category-dialog";
import { CreateProductDialog } from "./create-product-dialog";
import { CreateTableDialog } from "./create-table-dialog";
import { CreateUserDialog } from "./create-user-dialog";
import { EditCategoryDialog } from "./edit-category-dialog";
import { EditProductDialog } from "./edit-product-dialog";
import { EditTableDialog } from "./edit-table-dialog";
import { PrintTablesQrDialog } from "./print-tables-qr-dialog";
import { MarketingSection } from "./marketing-section";
import { RestaurantSettingsSection } from "./restaurant-settings-section";

const ROLE_AVATAR_STYLES: Record<UserRole, string> = {
  SUPER_ADMIN: "bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30",
  ADMIN: "bg-brand/15 text-brand border-brand/30",
  CASHIER: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30",
  WAITER: "bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30",
  KITCHEN: "bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30",
};

/**
 * Dashboard de administracion: indicadores ejecutivos del dia y gestion
 * moderna de mesas, categorias, productos, usuarios e identidad del restaurante.
 */
export function AdminView() {
  const { user: currentUser } = useSession();
  const queryClient = useQueryClient();
  const [editingTable, setEditingTable] = useState<TableResponse | null>(null);
  const [editingCategory, setEditingCategory] = useState<CategoryResponse | null>(null);
  const [editingProduct, setEditingProduct] = useState<ProductResponse | null>(null);

  // Filtros interactivos por pestaña
  const [tableViewMode, setTableViewMode] = useState<"grid" | "table">("grid");
  const [tableFilter, setTableFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [categorySearch, setCategorySearch] = useState("");

  const [productSearch, setProductSearch] = useState("");
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>("ALL");
  const [productStatusFilter, setProductStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"ALL" | UserRole>("ALL");

  const tablesQuery = useQuery({
    queryKey: queryKeys.tables.all(true),
    queryFn: () => api.get<TableResponse[]>(endpoints.tables.list(), { includeInactive: true }),
  });
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories.all(),
    queryFn: () => api.get<CategoryResponse[]>(endpoints.categories.list()),
  });
  const productsQuery = useQuery({
    queryKey: queryKeys.products.all(true),
    queryFn: () => api.get<ProductResponse[]>(endpoints.products.list(), { includeInactive: true }),
  });

  const today = todayIsoDate();
  const todaySalesQuery = useQuery({
    queryKey: queryKeys.sales.history(today, today, 0, 1),
    queryFn: () =>
      api.get<SalesHistoryResponse>(endpoints.sales.history(), { from: today, to: today, size: 1 }),
  });
  const usersQuery = useQuery({
    queryKey: queryKeys.users.all(),
    queryFn: () => api.get<UserResponse[]>(endpoints.users.list()),
  });
  const todayAnalyticsQuery = useQuery({
    queryKey: queryKeys.analytics.summary(today, today),
    queryFn: () =>
      api.get<AnalyticsResponse>(endpoints.analytics.summary(), { from: today, to: today }),
  });

  const toggleUserActiveMutation = useMutation({
    mutationFn: ({ userId, active }: { userId: string; active: boolean }) =>
      api.patch<UserResponse>(endpoints.users.updateStatus(userId), {
        active,
      } satisfies UpdateUserStatusRequest),
    onSuccess: (user) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all() });
      toast.success(
        user.active ? `Usuario "${user.fullName}" activado.` : `Usuario "${user.fullName}" desactivado.`,
      );
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "No se pudo actualizar el usuario.";
      toast.error(message);
    },
  });

  const toggleTableActiveMutation = useMutation({
    mutationFn: ({ tableId, active }: { tableId: string; active: boolean }) =>
      api.patch<TableResponse>(endpoints.tables.updateStatus(tableId), {
        active,
      } satisfies UpdateTableStatusRequest),
    onSuccess: (table) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.tables.all(true) });
      toast.success(
        table.active ? `Mesa ${table.number} activada.` : `Mesa ${table.number} desactivada.`,
      );
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "No se pudo actualizar la mesa.";
      toast.error(message);
    },
  });

  const toggleProductActiveMutation = useMutation({
    mutationFn: ({ productId, active }: { productId: string; active: boolean }) =>
      api.patch<ProductResponse>(endpoints.products.updateStatus(productId), {
        active,
      } satisfies UpdateProductStatusRequest),
    onSuccess: (product) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.products.all(true) });
      toast.success(
        product.active
          ? `Producto "${product.name}" activado.`
          : `Producto "${product.name}" desactivado.`,
      );
    },
    onError: (error) => {
      const message =
        error instanceof ApiError ? error.message : "No se pudo actualizar el producto.";
      toast.error(message);
    },
  });

  const tables = useMemo(() => tablesQuery.data ?? [], [tablesQuery.data]);
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const products = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);
  const todaySummary = todaySalesQuery.data?.summary;

  // Estadisticas rapidas de Mesas
  const activeTablesCount = useMemo(() => tables.filter((t) => t.active !== false).length, [tables]);
  const totalSeats = useMemo(
    () => tables.filter((t) => t.active !== false).reduce((sum, t) => sum + (t.capacity ?? 0), 0),
    [tables],
  );
  const occupiedTablesCount = useMemo(
    () => tables.filter((t) => t.active !== false && t.status && t.status !== "FREE").length,
    [tables],
  );

  const filteredTables = useMemo(() => {
    return tables
      .filter((t) => {
        if (tableFilter === "ACTIVE") return t.active !== false;
        if (tableFilter === "INACTIVE") return t.active === false;
        return true;
      })
      .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  }, [tables, tableFilter]);

  // Mapa de productos por categoria
  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.name ?? "Sin categoría");
    }
    return map;
  }, [categories]);

  const productCountByCategory = useMemo(() => {
    const map = new Map<string, { total: number; active: number }>();
    for (const p of products) {
      if (!p.categoryId) continue;
      const cur = map.get(p.categoryId) ?? { total: 0, active: 0 };
      cur.total += 1;
      if (p.active !== false) cur.active += 1;
      map.set(p.categoryId, cur);
    }
    return map;
  }, [products]);

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    return [...categories]
      .filter((c) => !q || (c.name ?? "").toLowerCase().includes(q))
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [categories, categorySearch]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productCategoryFilter !== "ALL" && p.categoryId !== productCategoryFilter) return false;
      if (productStatusFilter === "ACTIVE" && p.active === false) return false;
      if (productStatusFilter === "INACTIVE" && p.active !== false) return false;
      if (
        q &&
        !(p.name ?? "").toLowerCase().includes(q) &&
        !(p.description ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [products, productSearch, productCategoryFilter, productStatusFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== "ALL" && u.role !== userRoleFilter) return false;
      if (
        q &&
        !(u.fullName ?? "").toLowerCase().includes(q) &&
        !(u.email ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [users, userSearch, userRoleFilter]);

  const tenantSlug = currentUser?.slug ?? "menu";

  return (
    <ScreenShell
      title="Administración"
      subtitle="Resumen del día, gestión visual de mesas, carta, equipo e identidad del restaurante."
      actions={
        <ScreenMetric
          label="Cobrado hoy"
          value={todaySalesQuery.isLoading ? "—" : <Money amount={todaySummary?.total ?? 0} />}
          accent
        />
      }
      contentClassName="flex flex-col gap-6"
    >
      <TodayInsights
        analytics={todayAnalyticsQuery.data}
        analyticsLoading={todayAnalyticsQuery.isLoading}
        analyticsFailed={todayAnalyticsQuery.isError}
        salesCount={todaySummary?.count}
        salesTotal={todaySummary?.total}
        salesLoading={todaySalesQuery.isLoading}
      />

      <Tabs defaultValue="tables" className="flex flex-col gap-5">
        {/* PESTAÑAS RENOVADAS CON ICONOS Y CONTADORES */}
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1.5 rounded-2xl border border-border/80 bg-card/80 p-1.5 shadow-xs">
          <TabsTrigger
            value="tables"
            className="gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-brand-foreground data-[state=active]:shadow-xs"
          >
            <ArmchairIcon className="size-3.5" />
            Mesas <TabCount value={tablesQuery.data?.length} />
          </TabsTrigger>
          <TabsTrigger
            value="categories"
            className="gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-brand-foreground data-[state=active]:shadow-xs"
          >
            <FolderKanbanIcon className="size-3.5" />
            Categorías <TabCount value={categoriesQuery.data?.length} />
          </TabsTrigger>
          <TabsTrigger
            value="products"
            className="gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-brand-foreground data-[state=active]:shadow-xs"
          >
            <UtensilsCrossedIcon className="size-3.5" />
            Productos <TabCount value={productsQuery.data?.length} />
          </TabsTrigger>
          <TabsTrigger
            value="users"
            className="gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-brand-foreground data-[state=active]:shadow-xs"
          >
            <UsersIcon className="size-3.5" />
            Usuarios <TabCount value={usersQuery.data?.length} />
          </TabsTrigger>
          <TabsTrigger
            value="reservations"
            className="gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-brand-foreground data-[state=active]:shadow-xs"
          >
            <CalendarClockIcon className="size-3.5" />
            Reservaciones
          </TabsTrigger>
          <TabsTrigger
            value="marketing"
            className="gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-brand-foreground data-[state=active]:shadow-xs"
          >
            <GiftIcon className="size-3.5" />
            Cupones y Lealtad
          </TabsTrigger>
          <TabsTrigger
            value="restaurant"
            className="gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-brand data-[state=active]:text-brand-foreground data-[state=active]:shadow-xs"
          >
            <StoreIcon className="size-3.5" />
            Restaurante
          </TabsTrigger>
        </TabsList>

        {/* ================================================================ */}
        {/* 1. PESTAÑA MESAS (PLANO VISUAL EN TARJETAS + TABLA + QR)         */}
        {/* ================================================================ */}
        <TabsContent value="tables" className="flex flex-col gap-4">
          <Card className="border-border/80 shadow-xs">
            <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 font-semibold text-brand">
                  <ArmchairIcon className="size-3.5" />
                  {activeTablesCount} activas · {totalSeats} lugares
                </span>
                {occupiedTablesCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-1 font-semibold text-amber-700 dark:text-amber-300">
                    <span className="size-1.5 rounded-full bg-amber-500 animate-pulse" />
                    {occupiedTablesCount} ocupadas
                  </span>
                )}
                <div className="flex rounded-lg border border-border/80 bg-muted/30 p-0.5">
                  {(
                    [
                      { id: "ALL", label: "Todas" },
                      { id: "ACTIVE", label: "Activas" },
                      { id: "INACTIVE", label: "Inactivas" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTableFilter(f.id)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                        tableFilter === f.id
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-border/80 bg-muted/30 p-0.5">
                  <button
                    type="button"
                    onClick={() => setTableViewMode("grid")}
                    aria-label="Vista de tarjetas de mesas"
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                      tableViewMode === "grid"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <LayoutGridIcon className="size-3.5" />
                    Tarjetas
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableViewMode("table")}
                    aria-label="Vista de tabla de mesas"
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                      tableViewMode === "table"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <ListIcon className="size-3.5" />
                    Lista
                  </button>
                </div>
                <PrintTablesQrDialog tables={tables} />
                <CreateTableDialog />
              </div>
            </CardContent>
          </Card>

          <QueryState
            isLoading={tablesQuery.isLoading}
            error={tablesQuery.error}
            isEmpty={tables.length === 0}
            emptyMessage="Todavía no hay mesas. Crea la primera con el botón de arriba."
          >
            {filteredTables.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  No hay mesas en este filtro.
                </CardContent>
              </Card>
            ) : tableViewMode === "grid" ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredTables.map((table) => {
                  const isTogglingThisRow =
                    toggleTableActiveMutation.isPending &&
                    toggleTableActiveMutation.variables?.tableId === table.id;
                  const isActive = table.active !== false;
                  return (
                    <Card
                      key={table.id}
                      className={cn(
                        "group relative overflow-hidden border-border/80 shadow-xs transition-all hover:border-brand/50 hover:shadow-sm",
                        !isActive && "opacity-60",
                      )}
                    >
                      <CardContent className="flex flex-col gap-3.5 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <div
                              className={cn(
                                "flex size-11 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold shadow-xs",
                                isActive
                                  ? "bg-brand text-brand-foreground"
                                  : "bg-muted text-muted-foreground",
                              )}
                            >
                              M{table.number ?? "?"}
                            </div>
                            <div>
                              <h3 className="font-display text-lg font-bold leading-tight text-foreground">
                                Mesa {table.number ?? "—"}
                              </h3>
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                <UsersIcon className="size-3" />
                                {table.capacity ?? 0}{" "}
                                {table.capacity === 1 ? "persona" : "personas"}
                              </p>
                            </div>
                          </div>

                          <Badge data-tone={isActive ? "green" : "neutral"}>
                            {isActive ? "Activa" : "Inactiva"}
                          </Badge>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2">
                          {table.status ? (
                            <StatusBadge kind="table" status={table.status} />
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                          {isActive && table.number !== undefined && (
                            <a
                              href={`/m/${tenantSlug}/${table.number}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
                            >
                              Menú QR
                              <ExternalLinkIcon className="size-3" />
                            </a>
                          )}
                        </div>

                        <div className="flex items-center gap-2 pt-0.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingTable(table)}
                            className="h-8 flex-1 gap-1 text-xs"
                          >
                            <PencilIcon className="size-3" />
                            Editar
                          </Button>
                          <Button
                            variant={isActive ? "destructive" : "outline"}
                            size="sm"
                            disabled={isTogglingThisRow}
                            onClick={() =>
                              toggleTableActiveMutation.mutate({
                                tableId: table.id,
                                active: !isActive,
                              })
                            }
                            className="h-8 flex-1 text-xs"
                          >
                            {isTogglingThisRow
                              ? "Guardando…"
                              : isActive
                              ? "Dar de baja"
                              : "Reactivar"}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : (
              <Card className="border-border/80 shadow-xs">
                <CardContent className="p-0 sm:p-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Número</TableHead>
                        <TableHead>Capacidad</TableHead>
                        <TableHead>Ocupación</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredTables.map((table) => {
                        const isTogglingThisRow =
                          toggleTableActiveMutation.isPending &&
                          toggleTableActiveMutation.variables?.tableId === table.id;
                        const isActive = table.active !== false;
                        return (
                          <TableRow key={table.id} className={cn(!isActive && "opacity-60")}>
                            <TableCell className="font-mono text-sm font-bold">
                              Mesa {table.number ?? "—"}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {table.capacity ?? 0} personas
                            </TableCell>
                            <TableCell>
                              {table.status ? <StatusBadge kind="table" status={table.status} /> : "—"}
                            </TableCell>
                            <TableCell>
                              <Badge data-tone={isActive ? "green" : "neutral"}>
                                {isActive ? "Activa" : "Inactiva"}
                              </Badge>
                            </TableCell>
                            <TableCell className="flex justify-end gap-2 text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setEditingTable(table)}
                              >
                                Editar
                              </Button>
                              <Button
                                variant={isActive ? "destructive" : "outline"}
                                size="sm"
                                disabled={isTogglingThisRow}
                                onClick={() =>
                                  toggleTableActiveMutation.mutate({
                                    tableId: table.id,
                                    active: !isActive,
                                  })
                                }
                              >
                                {isTogglingThisRow
                                  ? "Guardando…"
                                  : isActive
                                  ? "Dar de baja"
                                  : "Reactivar"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </QueryState>
        </TabsContent>

        {/* ================================================================ */}
        {/* 2. PESTAÑA CATEGORÍAS (TARJETAS VISUALES CON CONTEO DE PLATILLOS) */}
        {/* ================================================================ */}
        <TabsContent value="categories" className="flex flex-col gap-4">
          <Card className="border-border/80 shadow-xs">
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-xs">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="Buscar categoría..."
                  aria-label="Buscar categoría"
                  className="h-9 pl-9 pr-8 text-xs"
                />
                {categorySearch && (
                  <button
                    type="button"
                    onClick={() => setCategorySearch("")}
                    aria-label="Limpiar búsqueda de categorías"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                )}
              </div>
              <CreateCategoryDialog />
            </CardContent>
          </Card>

          <QueryState
            isLoading={categoriesQuery.isLoading}
            error={categoriesQuery.error}
            isEmpty={categories.length === 0}
            emptyMessage="Todavía no hay categorías. Crea la primera con el botón de arriba."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredCategories.map((category) => {
                const stats = productCountByCategory.get(category.id) ?? { total: 0, active: 0 };
                const emoji = getCategoryEmoji(category.name ?? "");
                const windowLabel = formatCategoryWindow(
                  category.availableFrom,
                  category.availableUntil,
                );
                return (
                  <Card
                    key={category.id}
                    className="border-border/80 shadow-xs transition-all hover:border-brand/50 hover:shadow-sm"
                  >
                    <CardContent className="flex items-center justify-between gap-3 p-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-brand/20 bg-brand/10 text-xl">
                          <span aria-hidden>{emoji}</span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate font-display text-lg font-bold text-foreground">
                              {category.name ?? "Sin nombre"}
                            </h3>
                            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
                              #{category.sortOrder ?? 0}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            <strong className="font-mono text-foreground">{stats.total}</strong>{" "}
                            {stats.total === 1 ? "producto" : "productos"}
                            {stats.total > 0 && ` · ${stats.active} activos`}
                          </p>
                          {windowLabel && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-brand/30 bg-brand/10 px-2 py-0.5 font-mono text-[10px] font-bold text-brand">
                              🕐 {windowLabel}
                            </span>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingCategory(category)}
                        className="h-8 shrink-0 gap-1 text-xs"
                      >
                        <PencilIcon className="size-3" />
                        Editar
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </QueryState>
        </TabsContent>

        {/* ================================================================ */}
        {/* 3. PESTAÑA PRODUCTOS (BUSCADOR + FILTRO CATEGORÍA + MINIATURAS)   */}
        {/* ================================================================ */}
        <TabsContent value="products" className="flex flex-col gap-4">
          <Card className="border-border/80 shadow-xs">
            <CardContent className="flex flex-col gap-3 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="relative flex-1 lg:max-w-sm">
                  <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Buscar platillo o descripción..."
                    aria-label="Buscar producto"
                    className="h-9 pl-9 pr-8 text-xs"
                  />
                  {productSearch && (
                    <button
                      type="button"
                      onClick={() => setProductSearch("")}
                      aria-label="Limpiar búsqueda de productos"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <XIcon className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-lg border border-border/80 bg-muted/30 p-0.5">
                    {(
                      [
                        { id: "ALL", label: "Todos" },
                        { id: "ACTIVE", label: "Activos" },
                        { id: "INACTIVE", label: "Inactivos" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setProductStatusFilter(f.id)}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                          productStatusFilter === f.id
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <CreateProductDialog categories={categories} />
                </div>
              </div>

              {/* Chips de categorias */}
              {categories.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-3">
                  <button
                    type="button"
                    onClick={() => setProductCategoryFilter("ALL")}
                    className={cn(
                      "rounded-full border px-3 py-1 text-[11px] font-semibold transition-all",
                      productCategoryFilter === "ALL"
                        ? "border-brand bg-brand text-brand-foreground shadow-xs"
                        : "border-border/70 bg-muted/25 text-muted-foreground hover:border-brand/40 hover:text-foreground",
                    )}
                  >
                    Todas ({products.length})
                  </button>
                  {categories.map((cat) => {
                    const count = productCountByCategory.get(cat.id)?.total ?? 0;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setProductCategoryFilter(cat.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all",
                          productCategoryFilter === cat.id
                            ? "border-brand bg-brand text-brand-foreground shadow-xs"
                            : "border-border/70 bg-muted/25 text-muted-foreground hover:border-brand/40 hover:text-foreground",
                        )}
                      >
                        <span aria-hidden>{getCategoryEmoji(cat.name ?? "")}</span>
                        <span>{cat.name}</span>
                        <span className="font-mono opacity-75">({count})</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-border/80 shadow-xs">
            <CardContent className="p-0 sm:p-4">
              <QueryState
                isLoading={productsQuery.isLoading}
                error={productsQuery.error}
                isEmpty={products.length === 0}
                emptyMessage="Todavía no hay productos. Crea el primero con el botón de arriba."
              >
                {filteredProducts.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    Sin platillos que coincidan con el filtro seleccionado.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Platillo</TableHead>
                        <TableHead>Categoría</TableHead>
                        <TableHead className="text-right">Precio</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredProducts.map((product) => {
                        const isTogglingThisRow =
                          toggleProductActiveMutation.isPending &&
                          toggleProductActiveMutation.variables?.productId === product.id;
                        const categoryName =
                          (product.categoryId && categoryNameById.get(product.categoryId)) ||
                          "Sin categoría";
                        const visual = getFoodVisual(product.name ?? "", categoryName);
                        const imageSrc = product.imageUrl || visual.image;
                        const hasPromo =
                          typeof product.originalPrice === "number" &&
                          product.originalPrice > (product.price ?? 0);
                        const discountPct = hasPromo
                          ? Math.round(
                              (((product.originalPrice ?? 0) - (product.price ?? 0)) /
                                (product.originalPrice ?? 1)) *
                                100,
                            )
                          : 0;
                        const isActive = product.active !== false;
                        return (
                          <TableRow key={product.id} className={cn(!isActive && "opacity-60")}>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <div className="relative size-11 shrink-0 overflow-hidden rounded-xl border border-border/70 bg-muted">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={imageSrc}
                                    alt={product.name ?? "Platillo"}
                                    className="size-full object-cover"
                                    onError={(e) => {
                                      const img = e.currentTarget;
                                      if (img.src !== visual.image) img.src = visual.image;
                                    }}
                                  />
                                  {product.imageUrl && (
                                    <span
                                      title="Foto personalizada"
                                      className="absolute right-0.5 bottom-0.5 size-2 rounded-full bg-emerald-500 ring-1 ring-white"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p className="truncate font-semibold text-foreground">
                                      {product.name ?? "—"}
                                    </p>
                                    {product.featured && (
                                      <span className="rounded-full bg-brand/15 px-1.5 py-0.2 text-[10px] font-bold text-brand">
                                        ⭐ Chef
                                      </span>
                                    )}
                                    {product.isNew && (
                                      <span className="rounded-full bg-indigo-500/15 px-1.5 py-0.2 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                                        ✨ Nuevo
                                      </span>
                                    )}
                                    {product.spicy && <span title="Picante" className="text-xs">🌶️</span>}
                                    {product.vegetarian && <span title="Vegetariano" className="text-xs">🌱</span>}
                                    {product.glutenFree && <span title="Sin gluten" className="text-xs">🌾</span>}
                                  </div>
                                  <p className="max-w-xs truncate text-xs text-muted-foreground">
                                    {product.description ?? "Sin descripción"}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/30 px-2.5 py-0.5 text-xs font-medium text-foreground">
                                <span aria-hidden>{getCategoryEmoji(categoryName)}</span>
                                {categoryName}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex flex-col items-end">
                                <div className="flex items-center gap-1.5">
                                  {hasPromo && (
                                    <span className="rounded-full bg-rose-500/15 px-1.5 py-0.2 font-mono text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                      −{discountPct}%
                                    </span>
                                  )}
                                  <Money
                                    amount={product.price ?? 0}
                                    className="font-mono text-sm font-bold text-brand"
                                  />
                                </div>
                                {hasPromo && product.originalPrice !== undefined && product.originalPrice !== null && (
                                  <Money
                                    amount={product.originalPrice}
                                    className="font-mono text-[11px] text-muted-foreground line-through"
                                  />
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge data-tone={isActive ? "green" : "neutral"}>
                                {isActive ? "Activo" : "Inactivo"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setEditingProduct(product)}
                                  className="h-8 gap-1 px-2.5 text-xs"
                                >
                                  <PencilIcon className="size-3" />
                                  Editar
                                </Button>
                                <Button
                                  variant={isActive ? "destructive" : "outline"}
                                  size="sm"
                                  disabled={isTogglingThisRow}
                                  onClick={() =>
                                    toggleProductActiveMutation.mutate({
                                      productId: product.id,
                                      active: !isActive,
                                    })
                                  }
                                  className="h-8 px-2.5 text-xs"
                                >
                                  {isTogglingThisRow
                                    ? "Guardando…"
                                    : isActive
                                    ? "Dar de baja"
                                    : "Reactivar"}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </QueryState>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================ */}
        {/* 4. PESTAÑA USUARIOS (FILTRO POR ROL + AVATARES DE EQUIPO)        */}
        {/* ================================================================ */}
        <TabsContent value="users" className="flex flex-col gap-4">
          <Card className="border-border/80 shadow-xs">
            <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative flex-1 lg:max-w-sm">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Buscar por nombre o correo..."
                  aria-label="Buscar usuario"
                  className="h-9 pl-9 pr-8 text-xs"
                />
                {userSearch && (
                  <button
                    type="button"
                    onClick={() => setUserSearch("")}
                    aria-label="Limpiar búsqueda de usuarios"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1 rounded-lg border border-border/80 bg-muted/30 p-0.5">
                  {(
                    [
                      { id: "ALL", label: "Todos" },
                      { id: "ADMIN", label: "Admin" },
                      { id: "CASHIER", label: "Caja" },
                      { id: "WAITER", label: "Mesero" },
                      { id: "KITCHEN", label: "Cocina" },
                    ] as const
                  ).map((roleTab) => (
                    <button
                      key={roleTab.id}
                      type="button"
                      onClick={() => setUserRoleFilter(roleTab.id)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all",
                        userRoleFilter === roleTab.id
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {roleTab.label}
                    </button>
                  ))}
                </div>
                <CreateUserDialog />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/80 shadow-xs">
            <CardContent className="p-0 sm:p-4">
              <QueryState
                isLoading={usersQuery.isLoading}
                error={usersQuery.error}
                isEmpty={users.length === 0}
                emptyMessage="Todavía no hay usuarios. Crea el primero con el botón de arriba."
              >
                {filteredUsers.length === 0 ? (
                  <div className="py-10 text-center text-sm text-muted-foreground">
                    No hay miembros del equipo que coincidan con este filtro.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Colaborador</TableHead>
                        <TableHead>Correo</TableHead>
                        <TableHead>Rol</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUsers.map((user) => {
                        const isTogglingThisRow =
                          toggleUserActiveMutation.isPending &&
                          toggleUserActiveMutation.variables?.userId === user.id;
                        const isActive = user.active !== false;
                        const avatarCls =
                          (user.role && ROLE_AVATAR_STYLES[user.role]) ||
                          ROLE_AVATAR_STYLES.ADMIN;
                        return (
                          <TableRow key={user.id} className={cn(!isActive && "opacity-60")}>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <span
                                  className={cn(
                                    "flex size-9 shrink-0 items-center justify-center rounded-full border font-display text-sm font-bold",
                                    avatarCls,
                                  )}
                                >
                                  {monogramOf(user.fullName)}
                                </span>
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="truncate font-semibold text-foreground">
                                    {user.fullName ?? "—"}
                                  </span>
                                  {user.id === currentUser?.userId && (
                                    <span className="rounded-full bg-brand/15 px-2 py-0.5 text-[10px] font-bold text-brand">
                                      tú
                                    </span>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                <MailIcon className="size-3.5 opacity-60" />
                                {user.email ?? "—"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="gap-1">
                                <ShieldCheckIcon className="size-3 text-brand" />
                                {user.role ? USER_ROLE_LABELS[user.role] : "—"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge data-tone={isActive ? "green" : "neutral"}>
                                {isActive ? "Activo" : "Inactivo"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant={isActive ? "destructive" : "outline"}
                                size="sm"
                                disabled={isTogglingThisRow}
                                onClick={() =>
                                  toggleUserActiveMutation.mutate({
                                    userId: user.id,
                                    active: !isActive,
                                  })
                                }
                                className="h-8 px-3 text-xs"
                              >
                                {isTogglingThisRow
                                  ? "Guardando…"
                                  : isActive
                                  ? "Desactivar"
                                  : "Activar"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </QueryState>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ================================================================ */}
        {/* 5. PESTAÑA RESERVACIONES Y LISTA DE ESPERA (WAITLIST)            */}
        {/* ================================================================ */}
        <TabsContent value="reservations" className="flex flex-col gap-4">
          <ReservationsManager />
        </TabsContent>

        {/* ================================================================ */}
        {/* 6. PESTAÑA CUPONES Y LEALTAD (BLOQUE 3)                          */}
        {/* ================================================================ */}
        <TabsContent value="marketing" className="flex flex-col gap-4">
          <MarketingSection />
        </TabsContent>

        {/* ================================================================ */}
        {/* 7. PESTAÑA RESTAURANTE (IDENTIDAD + CONFIGURACIÓN)                */}
        {/* ================================================================ */}
        <TabsContent value="restaurant" className="flex flex-col gap-4">
          <RestaurantSettingsSection />
        </TabsContent>
      </Tabs>

      <EditTableDialog
        table={editingTable}
        onOpenChange={(open) => {
          if (!open) setEditingTable(null);
        }}
      />
      <EditCategoryDialog
        key={editingCategory?.id ?? "none-category"}
        category={editingCategory}
        onOpenChange={(open) => {
          if (!open) setEditingCategory(null);
        }}
      />
      <EditProductDialog
        key={editingProduct?.id ?? "none"}
        product={editingProduct}
        categories={categories}
        onOpenChange={(open) => {
          if (!open) setEditingProduct(null);
        }}
      />
    </ScreenShell>
  );
}

/** Conteo junto al nombre de la pestaña; mientras carga no muestra nada. */
function TabCount({ value }: { value: number | undefined }) {
  if (value === undefined) {
    return null;
  }
  return (
    <span className="rounded-full bg-background/20 px-1.5 py-0.2 font-mono text-[11px] font-bold tabular-nums opacity-85">
      {value}
    </span>
  );
}

/** Productos de mayor ingreso que se listan en su tarjeta. */
const TOP_REVENUE_ROWS = 3;

interface TodayInsightsProps {
  analytics: AnalyticsResponse | undefined;
  analyticsLoading: boolean;
  analyticsFailed: boolean;
  salesCount: number | undefined;
  salesTotal: number | undefined;
  salesLoading: boolean;
}

/**
 * Indicadores ejecutivos del dia: producto mas vendido, top ingresos con barras,
 * ventas cobradas y ticket promedio.
 */
function TodayInsights({
  analytics,
  analyticsLoading,
  analyticsFailed,
  salesCount,
  salesTotal,
  salesLoading,
}: TodayInsightsProps) {
  const bestSeller = analytics?.topProducts?.[0];
  const topRevenue = (analytics?.pareto ?? [])
    .filter((row) => row.productName !== "Otros")
    .slice(0, TOP_REVENUE_ROWS);
  const count = salesCount ?? 0;
  const total = salesTotal ?? 0;
  const noSalesYet = "Sin ventas cobradas hoy todavía.";
  const analyticsMessage = analyticsLoading
    ? "—"
    : analyticsFailed
      ? "No se pudo cargar la analítica de hoy."
      : noSalesYet;

  return (
    <section
      aria-label="Indicadores de hoy"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
    >
      {/* KPI 1: Mas vendido hoy */}
      <Card className="border-brand/30 bg-gradient-to-br from-brand/10 via-card to-card shadow-xs">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardDescription className="eyebrow">Más vendido hoy</CardDescription>
            <span className="flex size-8 items-center justify-center rounded-xl bg-brand text-brand-foreground shadow-xs">
              <TrophyIcon className="size-4" />
            </span>
          </div>
          {bestSeller ? (
            <>
              <CardTitle className="mt-1 font-display text-[26px] font-bold leading-tight text-balance">
                {bestSeller.productName}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                <strong className="font-mono text-foreground">
                  {bestSeller.quantity} {bestSeller.quantity === 1 ? "unidad" : "unidades"}
                </strong>{" "}
                · <Money amount={bestSeller.revenue} className="font-mono font-semibold text-brand" />
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{analyticsMessage}</p>
          )}
        </CardHeader>
      </Card>

      {/* KPI 2: Mayor ingreso hoy */}
      <Card className="border-border/80 shadow-xs md:col-span-2 xl:col-span-1">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardDescription className="eyebrow">Mayor ingreso hoy</CardDescription>
            <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
              <TrendingUpIcon className="size-4" />
            </span>
          </div>
          {topRevenue.length > 0 ? (
            <ol className="mt-2 flex flex-col gap-2.5">
              {topRevenue.map((row, index) => (
                <li key={row.productName} className="flex flex-col gap-1 text-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate font-medium">
                      <span className="font-mono text-[11px] font-bold text-brand tabular-nums">
                        {index + 1}.
                      </span>{" "}
                      {row.productName}
                    </span>
                    <span className="shrink-0 font-mono text-xs tabular-nums">
                      <Money amount={row.revenue} className="font-semibold" />
                      <span className="ml-1.5 rounded bg-muted px-1 py-0.2 text-[10px] text-muted-foreground">
                        {Math.round(row.revenueShare)}%
                      </span>
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${Math.min(100, Math.max(6, row.revenueShare))}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{analyticsMessage}</p>
          )}
        </CardHeader>
      </Card>

      {/* KPI 3: Ventas de hoy */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardDescription className="eyebrow">Ventas de hoy</CardDescription>
            <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
              <ReceiptIcon className="size-4" />
            </span>
          </div>
          <CardTitle className="mt-1 font-display text-[34px] font-bold leading-none tabular-nums">
            {salesLoading ? "—" : count}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="border-t border-border/60 pt-2.5 text-sm text-muted-foreground">
            Cobrado:{" "}
            {salesLoading ? "—" : <Money amount={total} className="font-mono font-semibold text-foreground" />}
          </p>
        </CardContent>
      </Card>

      {/* KPI 4: Ticket promedio hoy */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="pb-2">
          <div className="flex items-start justify-between gap-2">
            <CardDescription className="eyebrow">Ticket promedio hoy</CardDescription>
            <span className="flex size-8 items-center justify-center rounded-xl bg-brand/12 text-brand">
              <UtensilsCrossedIcon className="size-4" />
            </span>
          </div>
          <CardTitle className="mt-1 font-display text-[34px] font-bold leading-none tabular-nums">
            {salesLoading ? "—" : count > 0 ? <Money amount={total / count} /> : "—"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="border-t border-border/60 pt-2.5 text-sm text-muted-foreground">
            {count > 0 ? `Sobre ${count} ${count === 1 ? "venta" : "ventas"}.` : noSalesYet}
          </p>
        </CardContent>
      </Card>
    </section>
  );
}
