/**
 * Tipos del contrato de API conocido hasta ahora. Los endpoints todavia estan
 * en construccion en el backend; este archivo solo describe las formas de
 * datos, no invoca nada.
 */

/** Roles exactos que reconoce el backend. */
export type UserRole = "SUPER_ADMIN" | "ADMIN" | "WAITER" | "KITCHEN" | "CASHIER";

/**
 * RFC 7807 Problem Details devuelto por el backend en respuestas de error.
 * `errors` mapea el nombre de un campo a su mensaje de validacion.
 */
export interface ProblemDetail {
  title?: string;
  detail?: string;
  status?: number;
  errors?: Record<string, string>;
}

/** POST /api/v1/signup */
export interface SignupRequest {
  restaurantName: string;
  /** Debe cumplir ^[a-z0-9-]{3,80}$ */
  slug: string;
  adminEmail: string;
  adminFullName: string;
  password: string;
  planCode: string;
}

export interface SignupResponse {
  tenantId: string;
  slug: string;
  adminEmail: string;
}

/**
 * POST /api/v1/auth/login
 * El slug es obligatorio porque el email solo es unico dentro de un
 * restaurante, no en toda la plataforma.
 */
export interface LoginRequest {
  slug: string;
  email: string;
  password: string;
}

export interface LoginResponse {
  userId: string;
  fullName: string;
  role: UserRole;
  twoFactorRequired: boolean;
}

/** GET /api/v1/platform/plans (requiere rol SUPER_ADMIN) */
export interface Plan {
  code: string;
  name: string;
  priceMonthly: number;
  maxUsers: number;
  maxTables: number;
  /** Restaurantes con una suscripcion vigente (ACTIVE o TRIALING) en este plan. */
  restaurants: number;
}

/** Cuerpo de PUT /api/v1/platform/plans/{code}; POST agrega `code`. */
export interface PlanRequest {
  name: string;
  priceMonthly: number;
  maxUsers: number;
  maxTables: number;
}

export type SubscriptionStatus = "ACTIVE" | "TRIALING" | "PAST_DUE" | "CANCELED";

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  ACTIVE: "Activa",
  TRIALING: "En prueba",
  PAST_DUE: "Pago vencido",
  CANCELED: "Cancelada",
};

/** Fila de GET /api/v1/platform/tenants. Plan y suscripcion son null si no tiene una vigente. */
export interface PlatformTenantSummary {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  createdAt: string;
  planCode: string | null;
  planName: string | null;
  priceMonthly: number | null;
  subscriptionStatus: SubscriptionStatus | null;
  currentPeriodEnd: string | null;
}

/** GET /api/v1/platform/tenants/{id}; tambien lo devuelven los cambios de estado y de plan. */
export interface PlatformTenantDetail {
  summary: PlatformTenantSummary;
  timezone: string;
  usage: { users: number; maxUsers: number; tables: number; maxTables: number };
  history: Array<{
    planCode: string | null;
    planName: string | null;
    status: SubscriptionStatus;
    startedAt: string;
    currentPeriodEnd: string | null;
    canceledAt: string | null;
  }>;
}

/** GET /api/v1/platform/overview */
export interface PlatformOverview {
  restaurants: number;
  activeRestaurants: number;
  inactiveRestaurants: number;
  newLast30Days: number;
  trialing: number;
  /** Suma del precio mensual de las suscripciones ACTIVE; las de prueba no cuentan. */
  monthlyRecurringRevenue: number;
  byPlan: Array<{ code: string; name: string; priceMonthly: number; restaurants: number }>;
}

/** Periodos y entornos de GET /api/v1/platform/telemetry. */
export type TelemetryPeriod = "24h" | "7d" | "30d";
export type TelemetryEnvironment = "production" | "all";

/**
 * GET /api/v1/platform/telemetry (solo SUPER_ADMIN): metricas, trazas, logs e
 * issues de Sentry, ya agregados. Porcentajes de 0 a 100; `null` significa
 * "sin trafico en el periodo", no cero. Los timestamps de las series son
 * segundos Unix.
 */
export interface TelemetryReport {
  period: TelemetryPeriod;
  environment: TelemetryEnvironment;
  generatedAt: string;
  sentryUrl: string;
  slo: { criticalLatencyP95Ms: number; successRatePercent: number };
  summary: {
    apiSuccessRate: number | null;
    apiRequests: number;
    apiServerErrors: number;
    apiClientRejections: number;
    worstCriticalP95Ms: number | null;
    worstCriticalRoute: string | null;
    checkoutConversion: number | null;
    unresolvedIssues: number;
    unresolvedIssuesCapped: boolean;
  };
  metrics: {
    totals: Record<string, number>;
    series: Array<{
      timestamp: number;
      ordersOpened: number;
      checkoutsCompleted: number;
      loginFailures: number;
    }>;
  };
  traces: {
    endpoints: Array<{
      component: string;
      name: string;
      count: number;
      p95Ms: number;
      critical: boolean;
    }>;
    series: Array<{ timestamp: number; requests: number; p95Ms: number | null }>;
  };
  logs: {
    series: Array<{ timestamp: number; info: number; warn: number; error: number }>;
    topMessages: Array<{ component: string; severity: string; message: string; count: number }>;
  };
  issues: Array<{
    shortId: string;
    title: string;
    component: string;
    level: string;
    count: number;
    lastSeen: string | null;
    url: string | null;
  }>;
}

// ---------------------------------------------------------------------------
// Dominio: mesas, catalogo, ordenes. Todos los enums llegan del backend como
// strings, no como numeros.
// ---------------------------------------------------------------------------

export type TableStatus = "FREE" | "OCCUPIED" | "RESERVED" | "CLEANING";

export type OrderStatus = "NEW" | "SENT" | "READY" | "PAID" | "CANCELED";

export type KitchenItemStatus =
  | "PENDING"
  | "IN_PREPARATION"
  | "READY"
  | "DELIVERED";

export type PaymentMethod = "CASH" | "CARD" | "TRANSFER" | "MIXED" | "MERCADOPAGO";

export type InventoryMovementType = "IN" | "OUT" | "ADJUSTMENT" | "WASTE";

export type StockLevel = "OK" | "LOW" | "NEGATIVE";

export interface TableResponse {
  id: string;
  number: number;
  capacity: number;
  status: TableStatus;
  waiterId: string | null;
  active: boolean;
}

export interface CategoryResponse {
  id: string;
  name: string;
  sortOrder: number;
}

export interface ProductResponse {
  id: string;
  name: string;
  description: string | null;
  price: number;
  categoryId: string | null;
  active: boolean;
  /** Marca «Vegetariano» del menú QR. */
  vegetarian: boolean;
  /** Marca «Picante» del menú QR. */
  spicy: boolean;
}

export interface OrderItemResponse {
  id: string;
  productId: string | null;
  productName: string;
  unitPrice: number;
  quantity: number;
  kitchenStatus: KitchenItemStatus;
  notes: string | null;
}

export interface OrderResponse {
  id: string;
  folio: string;
  tableId: string | null;
  waiterId: string | null;
  guestCount: number;
  status: OrderStatus;
  total: number;
  openedAt: string;
  sentToKitchenAt: string | null;
  closedAt: string | null;
  items: OrderItemResponse[];
  /** Token publico para seguir el pedido desde el menu QR (V19). */
  trackingToken?: string;
}

export type TrackingStage = "RECEIVED" | "PREPARING" | "READY" | "DELIVERED" | "CANCELED";

/**
 * GET /api/v1/public/{slug}/orders/{token}: avance del pedido para el comensal.
 * Sin precios ni datos del personal. `estimatedReadyAt` sale del modelo local
 * de tiempos de cocina; es null cuando ya no queda nada en cocina.
 */
export interface PublicOrderTracking {
  restaurantName: string;
  folio: string;
  tableNumber: number | null;
  stage: TrackingStage;
  placedAt: string;
  estimatedReadyAt: string | null;
  approximate: boolean;
  basedOnSamples: number;
  items: Array<{ name: string; quantity: number; status: KitchenItemStatus }>;
  updatedAt: string;
}

/**
 * Pagina de un listado (CAL-16) — verificado contra shared/web/PageResponse.
 * `page` empieza en 0; `totalElements` y `totalPages` cuentan solo filas del
 * restaurante de la sesion (RLS).
 */
export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Igual que OrderResponse pero sin `items`, `sentToKitchenAt` ni `closedAt` (listados). */
export type OrderSummaryResponse = Omit<
  OrderResponse,
  "items" | "sentToKitchenAt" | "closedAt"
>;

export interface CreateTableRequest {
  number: number;
  capacity: number;
}

export interface CreateCategoryRequest {
  name: string;
  sortOrder?: number;
}

export interface CreateProductRequest {
  name: string;
  description?: string;
  price: number;
  categoryId?: string;
  vegetarian?: boolean;
  spicy?: boolean;
}

/** PUT /api/v1/products/{id} — verificado contra UpdateProductRequest. El
 * precio nuevo nunca toca las lineas de ordenes ya existentes: cada una
 * conserva su propia copia del precio al momento de agregarse. */
export interface UpdateProductRequest {
  name: string;
  description?: string;
  price: number;
  categoryId?: string;
  /** Sin valor, el backend conserva la marca actual. */
  vegetarian?: boolean;
  spicy?: boolean;
}

/** PATCH /api/v1/products/{id} — verificado contra UpdateProductStatusRequest. */
export interface UpdateProductStatusRequest {
  active: boolean;
}

/** PUT /api/v1/categories/{id} — verificado contra UpdateCategoryRequest.
 * A diferencia del alta, aqui `sortOrder` es obligatorio. */
export interface UpdateCategoryRequest {
  name: string;
  sortOrder: number;
}

/** PUT /api/v1/tables/{id} — verificado contra UpdateTableRequest. */
export interface UpdateTableRequest {
  number: number;
  capacity: number;
}

/** PATCH /api/v1/tables/{id} — verificado contra UpdateTableStatusRequest. */
export interface UpdateTableStatusRequest {
  active: boolean;
}

/**
 * GET/POST /api/v1/users — verificado contra UserResponse en
 * backend/src/main/java/com/callejon9/user/web/dto. Nunca incluye datos de
 * autenticacion (hash de password, secreto TOTP).
 */
export interface UserResponse {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
}

/** POST /api/v1/users — verificado contra CreateUserRequest. El rol nunca
 * puede ser SUPER_ADMIN: el backend lo rechaza con 400. */
export interface CreateUserRequest {
  email: string;
  fullName: string;
  role: UserRole;
  password: string;
}

/** PATCH /api/v1/users/{id} — verificado contra UpdateUserStatusRequest. */
export interface UpdateUserStatusRequest {
  active: boolean;
}

export interface OpenOrderRequest {
  tableId: string;
  guestCount: number;
}

export interface AddOrderItemsRequest {
  items: {
    productId: string;
    quantity: number;
    notes?: string;
  }[];
}

/** GET /api/v1/auth/me — verificado contra AuthController.me / MeResponse. */
export interface SessionResponse {
  userId: string;
  fullName: string;
  role: UserRole;
  tenantId: string;
  slug: string;
  restaurantName: string;
  /** ID IANA en el que el restaurante corta sus dias (CAL-19), ej. `America/Cancun`. */
  timezone: string;
}

/** GET/PATCH /api/v1/settings — verificado contra RestaurantSettingsResponse. Solo ADMIN. */
export interface RestaurantSettingsResponse {
  name: string;
  slug: string;
  timezone: string;
}

/** PATCH /api/v1/settings. El backend acepta solo IDs IANA geograficos. */
export interface UpdateRestaurantSettingsRequest {
  timezone: string;
}

// ---------------------------------------------------------------------------
// Cocina, cobro y tickets: verificado contra KitchenController/KitchenService,
// CheckoutController/CheckoutService y TicketController en
// backend/src/main/java/com/callejon9/{kitchen,sale,ticket}.
// ---------------------------------------------------------------------------

/** GET /api/v1/kitchen/orders — verificado contra KitchenItemResponse. */
export interface KitchenItemResponse {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  quantity: number;
  kitchenStatus: KitchenItemStatus;
  notes: string | null;
}

/** GET /api/v1/public/{slug}/tables — verificado contra PublicRestaurantTablesResponse. */
export interface PublicRestaurantTablesResponse {
  restaurantName: string;
  slug: string;
  /** Mesas activas, de menor a mayor. */
  tableNumbers: number[];
}

/** Por qué la mesa necesita al mesero — verificado contra WaiterCallReason. */
export type WaiterCallReason = "WAITER" | "BILL";

/**
 * Aviso de una mesa al mesero que entregan el canal en tiempo real y
 * `GET /api/v1/waiter-calls` — verificado contra WaiterCallResponse
 * (`/topic/tenant.{id}.waiter-calls`).
 */
export interface WaiterCallResponse {
  tableId: string;
  tableNumber: number;
  calledAt: string;
  /** `BILL`: la mesa pidió la cuenta desde el menú QR. */
  reason: WaiterCallReason;
}

/** GET /api/v1/kitchen/orders — verificado contra KitchenOrderResponse. */
export interface KitchenOrderResponse {
  id: string;
  folio: string;
  tableId: string | null;
  status: OrderStatus;
  sentToKitchenAt: string | null;
  items: KitchenItemResponse[];
}

/** POST /api/v1/kitchen/items/{itemId}/status — verificado contra UpdateKitchenItemStatusRequest. */
export interface UpdateKitchenItemStatusRequest {
  status: KitchenItemStatus;
}

/** POST /api/v1/orders/{id}/checkout — verificado contra CheckoutRequest (sale). */
export interface CheckoutRequest {
  payments: PaymentRequest[];
  tipPercent: number;
}

export interface PreferenceResponse {
  preferenceId: string;
  initPoint: string;
  sandboxInitPoint: string;
  qrCode: string;
  externalReference: string;
  total: number;
  folio: string;
  isMock: boolean;
}

export interface PaymentStatusResponse {
  orderId: string;
  folio: string;
  status: string;
  paid: boolean;
  ticketFolio: string | null;
  closedAt: string | null;
}

export interface PaymentRequest {
  method: Exclude<PaymentMethod, "MIXED">;
  amount: number;
}

/** POST /api/v1/cash-sessions */
export interface OpenCashSessionRequest {
  openingFund: number;
}

/** POST /api/v1/cash-sessions/{id}/close or /force-close */
export interface CloseCashSessionRequest {
  countedCash: number;
  reason?: string;
}

/** POST /api/v1/cash-sessions/{id}/movements */
export interface CashMovementRequest {
  type: "DEPOSIT" | "WITHDRAWAL";
  amount: number;
  reason: string;
}

export interface CashPaymentMethodSummary {
  method: PaymentMethod;
  paymentCount: number;
  appliedAmount: number;
  receivedAmount: number;
  changeAmount: number;
}

export interface CashMovementResponse {
  id: string;
  type: "DEPOSIT" | "WITHDRAWAL";
  amount: number;
  reason: string;
  recordedBy: string;
  createdAt: string;
}

export interface CashSessionListItem {
  id: string;
  cashierId: string;
  cashierName: string;
  openingFund: number;
  openedAt: string;
  closedAt: string | null;
  expectedCash: number | null;
  countedCash: number | null;
  difference: number | null;
  closureReason: string | null;
}

export interface CashSessionListResponse {
  sessions: CashSessionListItem[];
}

export interface CashSessionResponse extends CashSessionListItem {
  closedBy: string | null;
  paymentSummary: CashPaymentMethodSummary[];
  movements: CashMovementResponse[];
}

export interface TicketPaymentSnapshot {
  method: PaymentMethod;
  amount: number;
  receivedAmount: number;
  change: number;
}

/** Fotografia inmutable de una linea del ticket — verificado contra TicketItemSnapshot. */
export interface TicketItemSnapshot {
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

/** GET /api/v1/tickets/{id}, GET /api/v1/tickets?folio= y respuesta de POST checkout — verificado contra TicketResponse. */
export interface TicketResponse {
  id: string;
  saleId: string;
  orderId: string;
  folio: string;
  items: TicketItemSnapshot[];
  subtotal: number;
  tip: number;
  tipPercent: number;
  total: number;
  paymentMethod: PaymentMethod;
  closedAt: string;
  payments: TicketPaymentSnapshot[];
  change: number;
}

// ---------------------------------------------------------------------------
// Historial de ventas: verificado contra SaleHistoryRow, SaleHistorySummary y
// SalesHistoryResponse en backend/src/main/java/com/callejon9/sale/web/dto.
// ---------------------------------------------------------------------------

/**
 * Una fila del historial de ventas. `tableNumber`, `cashierName` y
 * `ticketId` pueden venir nulos (mesa eliminada, cajero dado de baja, o —
 * en teoria— una venta sin ticket todavia), asi que la pantalla debe
 * tolerarlos antes de mostrarlos o de armar un enlace al ticket.
 */
export interface SaleHistoryRow {
  id: string;
  orderFolio: string;
  tableNumber: number | null;
  cashierName: string | null;
  ticketId: string | null;
  paymentMethod: PaymentMethod;
  subtotal: number;
  tip: number;
  total: number;
  createdAt: string;
}

/** Numero de ventas y suma de sus totales para el rango solicitado, calculado por el servidor. */
export interface SaleHistorySummary {
  count: number;
  total: number;
}

/**
 * GET /api/v1/sales — verificado contra SalesHistoryResponse. `sales` es una
 * pagina; `summary` y `paymentMix` cubren el rango completo.
 */
export interface SalesHistoryResponse {
  sales: PageResponse<SaleHistoryRow>;
  summary: SaleHistorySummary;
  paymentMix: { method: PaymentMethod; count: number; total: number }[];
}

// ---------------------------------------------------------------------------
// Analitica: verificado contra ParetoRow, SalesByDayRow, PaymentMixRow y
// AnalyticsResponse en backend/src/main/java/com/callejon9/analytics/web/dto.
// Los tres porcentajes (`revenueShare`, `cumulativeShare`, `share`) viajan en
// escala 0-100, nunca como fraccion 0-1.
// ---------------------------------------------------------------------------

/** Una fila del Pareto de productos. Los ultimos productos por ingreso se pliegan en una fila "Otros". */
export interface ParetoRow {
  productName: string;
  revenue: number;
  revenueShare: number;
  cumulativeShare: number;
}

/** Ventas de un dia del rango. Un dia sin ventas viene igual, con `total` y `count` en cero. */
export interface SalesByDayRow {
  /** Fecha ISO (`yyyy-MM-dd`), ya resuelta en la zona horaria del negocio. */
  day: string;
  total: number;
  count: number;
}

/** Ventas del rango agrupadas por metodo de pago. */
export interface PaymentMixRow {
  method: PaymentMethod;
  count: number;
  total: number;
  share: number;
}

/** Producto del ranking de mas vendidos: ordenado por unidades, no por ingreso. */
export interface TopProductRow {
  productName: string;
  quantity: number;
  revenue: number;
}

/** GET /api/v1/analytics — verificado contra AnalyticsResponse. */
export interface AnalyticsResponse {
  pareto: ParetoRow[];
  salesByDay: SalesByDayRow[];
  paymentMix: PaymentMixRow[];
  /** Hasta cinco productos con mas unidades vendidas del rango. */
  topProducts: TopProductRow[];
}

/** GET /api/v1/inventory/items — verificado contra InventoryItemResponse. */
export interface InventoryItemResponse {
  id: string;
  name: string;
  unit: string;
  stock: number;
  minStock: number;
  unitCost: number;
  active: boolean;
  level: StockLevel;
}

/**
 * Una fila del ledger. `reason` y `userName` pueden venir nulos: el motivo es
 * opcional salvo en mermas, y el usuario pudo darse de baja.
 */
export interface InventoryMovementRow {
  id: string;
  inventoryItemId: string;
  itemName: string;
  unit: string;
  movementType: InventoryMovementType;
  /** Como se capturo: sin signo salvo en ajustes. Para mostrar, usa `signedQuantity`. */
  quantity: number;
  /** El efecto sobre el stock con su signo, ya resuelto por el backend: una salida de 5 llega como -5. */
  signedQuantity: number;
  reason: string | null;
  userName: string | null;
  createdAt: string;
}

export interface RegisteredMovementResponse {
  id: string;
  inventoryItemId: string;
  movementType: InventoryMovementType;
  quantity: number;
  reason: string | null;
  createdAt: string;
}

export interface CreateInventoryItemRequest {
  name: string;
  unit: string;
  minStock?: number;
  unitCost?: number;
  /** Opcional. Si viene, el backend registra su movimiento IN "Stock inicial". */
  initialStock?: number;
}

export interface UpdateInventoryItemRequest {
  name: string;
  unit: string;
  minStock?: number;
  unitCost?: number;
}

export interface UpdateInventoryItemStatusRequest {
  active: boolean;
}

/**
 * `quantity` en entradas, salidas y mermas; `countedStock` solo en ajustes, y
 * nunca los dos: el backend rechaza la combinacion con 400. El delta de un
 * ajuste lo calcula el servidor, no este cliente.
 */
export interface RegisterMovementRequest {
  inventoryItemId: string;
  movementType: InventoryMovementType;
  quantity?: number;
  countedStock?: number;
  reason?: string;
}

// ---------------------------------------------------------------------------
// Etiquetas en espanol. Este archivo es el unico lugar donde los
// identificadores en ingles y la copia en espanol se encuentran.
// ---------------------------------------------------------------------------

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  NEW: "Nueva",
  SENT: "Enviada a cocina",
  READY: "Lista",
  PAID: "Pagada",
  CANCELED: "Cancelada",
};

export const TABLE_STATUS_LABELS: Record<TableStatus, string> = {
  FREE: "Libre",
  OCCUPIED: "Ocupada",
  RESERVED: "Reservada",
  CLEANING: "En limpieza",
};

export const KITCHEN_STATUS_LABELS: Record<KitchenItemStatus, string> = {
  PENDING: "Pendiente",
  IN_PREPARATION: "En preparación",
  READY: "Listo",
  DELIVERED: "Entregado",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Efectivo",
  CARD: "Tarjeta",
  TRANSFER: "Transferencia",
  MIXED: "Mixto",
  MERCADOPAGO: "MercadoPago",
};

export const MOVEMENT_TYPE_LABELS: Record<InventoryMovementType, string> = {
  IN: "Entrada",
  OUT: "Salida",
  ADJUSTMENT: "Ajuste",
  WASTE: "Merma",
};

export const STOCK_LEVEL_LABELS: Record<StockLevel, string> = {
  OK: "Suficiente",
  LOW: "Bajo mínimo",
  NEGATIVE: "Negativo",
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: "Super administrador",
  ADMIN: "Administrador",
  WAITER: "Mesero",
  KITCHEN: "Cocina",
  CASHIER: "Cajero",
};

/** GET /api/v1/public/status: estado publico de la plataforma (solo agregados). */
export type PublicServiceStatus = "OPERATIONAL" | "DEGRADED" | "OUTAGE";

export interface PublicStatusResponse {
  overall: PublicServiceStatus;
  checkedAt: string;
  components: Array<{ name: string; status: PublicServiceStatus; detail: string }>;
  history: {
    available: boolean;
    sloPercent: number;
    availability90d: number | null;
    availabilityLast24h: number | null;
    /** `availability` y `p95Ms` son null en un dia sin trafico. */
    days: Array<{ date: string; availability: number | null; p95Ms: number | null }>;
  };
}

/**
 * GET /api/v1/analytics/insights (solo ADMIN): pronostico de la proxima semana,
 * horas pico y alertas. Calculado en el servidor con datos del propio
 * restaurante; nada sale a servicios externos.
 */
export interface AnalyticsInsights {
  generatedAt: string;
  forecast: {
    available: boolean;
    reason: string | null;
    days: Array<{ date: string; weekday: string; expected: number; low: number; high: number }>;
    expectedWeekTotal: number;
    /** Dias atipicos (mas de 3 veces su mediana) que no entraron al promedio. */
    excludedOutliers: number;
  };
  peakHours: Array<{ hour: number; averageSales: number }>;
  alerts: Array<{ severity: "WARNING" | "INFO" | "GOOD"; title: string; detail: string }>;
  /** Dias con mas de 3 veces la mediana de ventas; no cuentan para horas pico ni tendencias. */
  atypicalDays: number;
}
