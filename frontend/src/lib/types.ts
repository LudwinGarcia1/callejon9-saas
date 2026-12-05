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

export type CurrencyCode = "MXN" | "USD" | "COP" | "EUR";

export type SeasonalThemeId =
  | "NAVIDAD"
  | "SAN_VALENTIN"
  | "DIA_DE_MUERTOS"
  | "HALLOWEEN"
  | "FIESTAS_PATRIAS";

export type OrderType = "DINE_IN" | "PICKUP" | "DELIVERY";

export type PrepStation = "KITCHEN" | "BAR" | "DESSERTS" | "GRILL";

export type ReservationEntryType = "RESERVATION" | "WAITLIST";

export type ReservationStatus =
  | "PENDING"
  | "CONFIRMED"
  | "WAITING"
  | "NOTIFIED"
  | "SEATED"
  | "CANCELED";

export interface RecipeIngredientInput {
  inventoryItemId: string;
  quantity: number;
}

export interface RecipeIngredientView {
  inventoryItemId: string;
  ingredientName: string;
  unit: string;
  quantity: number;
  unitCost: number;
  lineCost: number;
  availableStock: number;
}

export interface ReservationResponse {
  id: string;
  code: string;
  entryType: ReservationEntryType;
  customerName: string;
  customerPhone: string;
  partySize: number;
  reservedDate: string | null;
  reservedTime: string | null;
  status: ReservationStatus;
  tableId: string | null;
  tableNumber: number | null;
  notes: string | null;
  createdAt: string;
}

export interface CreateReservationRequest {
  entryType?: ReservationEntryType;
  customerName: string;
  customerPhone: string;
  partySize: number;
  reservedDate?: string | null;
  reservedTime?: string | null;
  tableId?: string | null;
  notes?: string | null;
}

export interface UpdateReservationRequest {
  status?: ReservationStatus;
  tableId?: string | null;
  clearTable?: boolean;
  notes?: string | null;
}

export interface ProductModifierOption {
  id: string;
  name: string;
  nameEn?: string | null;
  priceDelta: number;
}

export interface ProductModifierGroup {
  id: string;
  name: string;
  nameEn?: string | null;
  required: boolean;
  multiSelect: boolean;
  maxSelect?: number | null;
  options: ProductModifierOption[];
}

export interface OrderItemModifier {
  groupName: string;
  optionName: string;
  priceDelta: number;
}

export interface SplitItemSelection {
  orderItemId: string;
  quantity: number;
}

export interface SplitItemsCheckoutRequest {
  items: SplitItemSelection[];
  tipPercent: number;
  payments: PaymentRequest[];
  couponCode?: string | null;
  loyaltyPhone?: string | null;
}

export interface CategoryResponse {
  id: string;
  name: string;
  sortOrder: number;
  availableFrom?: string | null;
  availableUntil?: string | null;
  nameEn?: string | null;
  prepStation?: PrepStation;
}

export interface ProductResponse {
  id: string;
  name: string;
  description: string | null;
  price: number;
  categoryId: string | null;
  active: boolean;
  imageUrl?: string | null;
  originalPrice?: number | null;
  featured?: boolean;
  spicy?: boolean;
  vegetarian?: boolean;
  glutenFree?: boolean;
  isNew?: boolean;
  modifierGroups?: ProductModifierGroup[];
  nameEn?: string | null;
  descriptionEn?: string | null;
  recipeIngredients?: RecipeIngredientView[];
  recipeCost?: number;
  grossMarginPercent?: number | null;
  autoDisableOnOutOfStock?: boolean;
  soldOut?: boolean;
}

export interface OrderItemResponse {
  id: string;
  productId: string | null;
  productName: string;
  unitPrice: number;
  quantity: number;
  paidQuantity?: number;
  kitchenStatus: KitchenItemStatus;
  notes: string | null;
  modifiers?: OrderItemModifier[];
  prepStation?: PrepStation;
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
  orderType?: OrderType;
  customerName?: string | null;
  customerPhone?: string | null;
  deliveryAddress?: string | null;
  pickupNotes?: string | null;
  couponCode?: string | null;
  discountAmount?: number;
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
  availableFrom?: string | null;
  availableUntil?: string | null;
  nameEn?: string | null;
  prepStation?: PrepStation;
}

export interface CreateProductRequest {
  name: string;
  description?: string;
  price: number;
  categoryId?: string;
  imageUrl?: string | null;
  originalPrice?: number | null;
  featured?: boolean;
  spicy?: boolean;
  vegetarian?: boolean;
  glutenFree?: boolean;
  isNew?: boolean;
  modifierGroups?: ProductModifierGroup[];
  nameEn?: string | null;
  descriptionEn?: string | null;
  recipeIngredients?: RecipeIngredientInput[];
  autoDisableOnOutOfStock?: boolean;
}

/** PUT /api/v1/products/{id} — verificado contra UpdateProductRequest. El
 * precio nuevo nunca toca las lineas de ordenes ya existentes: cada una
 * conserva su propia copia del precio al momento de agregarse. */
export interface UpdateProductRequest {
  name: string;
  description?: string;
  price: number;
  categoryId?: string;
  imageUrl?: string | null;
  originalPrice?: number | null;
  featured?: boolean;
  spicy?: boolean;
  vegetarian?: boolean;
  glutenFree?: boolean;
  isNew?: boolean;
  modifierGroups?: ProductModifierGroup[];
  nameEn?: string | null;
  descriptionEn?: string | null;
  recipeIngredients?: RecipeIngredientInput[];
  autoDisableOnOutOfStock?: boolean;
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
  availableFrom?: string | null;
  availableUntil?: string | null;
  nameEn?: string | null;
  prepStation?: PrepStation;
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
    modifierOptionIds?: string[];
  }[];
}

export interface CreateTakeoutOrderRequest {
  orderType: "PICKUP" | "DELIVERY";
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string | null;
  notes?: string | null;
  items: {
    productId: string;
    quantity: number;
    notes?: string | null;
    modifierOptionIds?: string[];
  }[];
  couponCode?: string | null;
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
  brandHue?: number;
  brandChroma?: number;
  brandHueDark?: number;
  brandChromaDark?: number;
  themeMode?: "light" | "dark";
  displayFont?: "serif" | "grotesk" | "sans" | "playfair" | "outfit" | "cinzel";
  menuLayout?: "grid" | "editorial" | "bistro";
  cornerRadius?: "organic" | "classic" | "sharp";
  surfaceMood?: "neutral" | "warm_paper" | "obsidian";
  slogan?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  ticketFooterMessage?: string | null;
  wifiSsid?: string | null;
  wifiPassword?: string | null;
  taxId?: string | null;
  promoBannerText?: string | null;
  instagramHandle?: string | null;
  whatsappNumber?: string | null;
  kitchenWarningMinutes?: number;
  kitchenCriticalMinutes?: number;
  kitchenSoundEnabled?: boolean;
  waiterSoundEnabled?: boolean;
  googleReviewsUrl?: string | null;
  currencyCode?: CurrencyCode;
  tipPresets?: string | null;
  seasonalTheme?: SeasonalThemeId | null;
  pickupEnabled?: boolean;
  deliveryEnabled?: boolean;
  deliveryFee?: number;
  bilingualMenuEnabled?: boolean;
  autoDeductInventory?: boolean;
  reservationsEnabled?: boolean;
}

/** GET /api/v1/public/{slug}/branding — identidad publica ligera para /login?r=slug. */
export interface PublicBrandingResponse {
  restaurantName: string;
  slug: string;
  brandHue: number;
  brandChroma: number;
  brandHueDark: number;
  brandChromaDark: number;
  themeMode: "light" | "dark";
  displayFont: "serif" | "grotesk" | "sans" | "playfair" | "outfit" | "cinzel";
  cornerRadius: "organic" | "classic" | "sharp";
  surfaceMood: "neutral" | "warm_paper" | "obsidian";
  slogan?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  seasonalTheme?: SeasonalThemeId | null;
}

/** GET/PATCH /api/v1/settings — verificado contra RestaurantSettingsResponse. Solo ADMIN. */
export interface RestaurantSettingsResponse {
  name: string;
  slug: string;
  timezone: string;
  brandHue: number;
  brandChroma: number;
  brandHueDark: number;
  brandChromaDark: number;
  themeMode: "light" | "dark";
  displayFont: "serif" | "grotesk" | "sans" | "playfair" | "outfit" | "cinzel";
  menuLayout: "grid" | "editorial" | "bistro";
  cornerRadius: "organic" | "classic" | "sharp";
  surfaceMood: "neutral" | "warm_paper" | "obsidian";
  slogan?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  ticketFooterMessage?: string | null;
  wifiSsid?: string | null;
  wifiPassword?: string | null;
  taxId?: string | null;
  promoBannerText?: string | null;
  instagramHandle?: string | null;
  whatsappNumber?: string | null;
  storyText?: string | null;
  openingHours?: string | null;
  address?: string | null;
  googleMapsUrl?: string | null;
  phoneNumber?: string | null;
  kitchenWarningMinutes?: number;
  kitchenCriticalMinutes?: number;
  kitchenSoundEnabled?: boolean;
  waiterSoundEnabled?: boolean;
  googleReviewsUrl?: string | null;
  currencyCode?: CurrencyCode;
  tipPresets?: string | null;
  seasonalTheme?: SeasonalThemeId | null;
  pickupEnabled?: boolean;
  deliveryEnabled?: boolean;
  deliveryFee?: number;
  bilingualMenuEnabled?: boolean;
  autoDeductInventory?: boolean;
  reservationsEnabled?: boolean;
}

/** PATCH /api/v1/settings. Actualizacion de zona horaria e identidad de marca (CAL-180). */
export interface UpdateRestaurantSettingsRequest {
  timezone?: string;
  brandHue?: number;
  brandChroma?: number;
  brandHueDark?: number;
  brandChromaDark?: number;
  themeMode?: "light" | "dark";
  displayFont?: "serif" | "grotesk" | "sans" | "playfair" | "outfit" | "cinzel";
  menuLayout?: "grid" | "editorial" | "bistro";
  cornerRadius?: "organic" | "classic" | "sharp";
  surfaceMood?: "neutral" | "warm_paper" | "obsidian";
  slogan?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  ticketFooterMessage?: string | null;
  wifiSsid?: string | null;
  wifiPassword?: string | null;
  taxId?: string | null;
  promoBannerText?: string | null;
  instagramHandle?: string | null;
  whatsappNumber?: string | null;
  storyText?: string | null;
  openingHours?: string | null;
  address?: string | null;
  googleMapsUrl?: string | null;
  phoneNumber?: string | null;
  kitchenWarningMinutes?: number;
  kitchenCriticalMinutes?: number;
  kitchenSoundEnabled?: boolean;
  waiterSoundEnabled?: boolean;
  googleReviewsUrl?: string | null;
  currencyCode?: CurrencyCode;
  tipPresets?: string | null;
  seasonalTheme?: SeasonalThemeId | "NONE" | "" | null;
  pickupEnabled?: boolean;
  deliveryEnabled?: boolean;
  deliveryFee?: number;
  bilingualMenuEnabled?: boolean;
  autoDeductInventory?: boolean;
  reservationsEnabled?: boolean;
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
  modifiers?: OrderItemModifier[];
  prepStation?: PrepStation;
}

/**
 * Llamada al mesero que entrega el canal en tiempo real — verificado contra
 * WaiterCallResponse (`/topic/tenant.{id}.waiter-calls`).
 */
export interface WaiterCallResponse {
  tableId: string;
  tableNumber: number;
  calledAt: string;
}

/** GET /api/v1/kitchen/orders — verificado contra KitchenOrderResponse. */
export interface KitchenOrderResponse {
  id: string;
  folio: string;
  tableId: string | null;
  status: OrderStatus;
  sentToKitchenAt: string | null;
  items: KitchenItemResponse[];
  orderType?: OrderType;
  customerName?: string | null;
  deliveryAddress?: string | null;
  pickupNotes?: string | null;
  couponCode?: string | null;
  discountAmount?: number;
}

/** POST /api/v1/kitchen/items/{itemId}/status — verificado contra UpdateKitchenItemStatusRequest. */
export interface UpdateKitchenItemStatusRequest {
  status: KitchenItemStatus;
}

/** POST /api/v1/orders/{id}/checkout — verificado contra CheckoutRequest (sale). */
export interface CheckoutRequest {
  payments: PaymentRequest[];
  tipPercent: number;
  couponCode?: string | null;
  loyaltyPhone?: string | null;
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
  couponCode?: string | null;
  discountAmount?: number;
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

/** Resumen ejecutivo con comparativa automatica contra el periodo anterior. */
export interface AnalyticsSummary {
  totalRevenue: number;
  previousRevenue: number;
  revenueChangePercent: number | null;
  totalTips: number;
  salesCount: number;
  previousSalesCount: number;
  salesCountChangePercent: number | null;
  averageTicket: number;
  previousAverageTicket: number;
  averageTicketChangePercent: number | null;
  totalUnitsSold: number;
}

/** Ventas agrupadas por hora del dia (0-23) en la zona horaria del negocio. */
export interface SalesByHourRow {
  hour: number;
  total: number;
  count: number;
}

/** Participacion de ingresos y unidades por categoria del menu. */
export interface CategoryRevenueRow {
  categoryName: string;
  units: number;
  revenue: number;
  share: number;
}

/** Rentabilidad real por platillo basada en el costo de su receta / escandallo. */
export interface ProductProfitabilityRow {
  productName: string;
  unitsSold: number;
  revenue: number;
  estimatedCost: number;
  grossProfit: number;
  marginPercent: number;
}

/** GET /api/v1/analytics — verificado contra AnalyticsResponse. */
export interface AnalyticsResponse {
  pareto: ParetoRow[];
  salesByDay: SalesByDayRow[];
  paymentMix: PaymentMixRow[];
  /** Hasta cinco productos con mas unidades vendidas del rango. */
  topProducts: TopProductRow[];
  /** KPIs agregados del periodo y comparativa vs periodo anterior. */
  summary?: AnalyticsSummary;
  /** Distribucion de ventas por hora del dia (0-23). */
  salesByHour?: SalesByHourRow[];
  /** Desglose de ingresos y unidades por categoria del menu. */
  categoryBreakdown?: CategoryRevenueRow[];
  /** Rentabilidad real por platillo con receta/escandallo configurada. */
  profitability?: ProductProfitabilityRow[];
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

// ---------------------------------------------------------------------------
// Bloque 3: Retencion y Marketing (#8 Cupones y #9 Lealtad / Tarjeta de Sellos)
// ---------------------------------------------------------------------------

export type CouponDiscountType = "PERCENT" | "FIXED";

export interface TenantCoupon {
  id: string;
  code: string;
  description: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxUses: number | null;
  usedCount: number;
  validFrom: string | null;
  validUntil: string | null;
  active: boolean;
  createdAt: string;
}

export interface CreateCouponRequest {
  code: string;
  description?: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  minOrderAmount?: number | null;
  maxUses?: number | null;
  validFrom?: string | null;
  validUntil?: string | null;
}

export interface CouponValidationResponse {
  valid: boolean;
  code: string;
  description: string | null;
  discountType: CouponDiscountType | null;
  discountValue: number;
  discountAmount: number;
  finalSubtotal: number;
  message: string;
}

export interface LoyaltyConfigResponse {
  enabled: boolean;
  stampsTarget: number;
  rewardTitle: string;
  minSpend: number;
}

export interface UpdateLoyaltyConfigRequest {
  enabled?: boolean;
  stampsTarget?: number;
  rewardTitle?: string;
  minSpend?: number;
}

export interface LoyaltyMember {
  id: string;
  customerPhone: string;
  customerName: string;
  customerEmail: string | null;
  stamps: number;
  totalVisits: number;
  rewardsAvailable: number;
  rewardsRedeemed: number;
  totalSpent: number;
  lastVisitAt: string | null;
  createdAt: string;
}

export interface LoyaltyCardResponse {
  enabled: boolean;
  stampsTarget: number;
  rewardTitle: string;
  minSpend: number;
  member: LoyaltyMember | null;
}
