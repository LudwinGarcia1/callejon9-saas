/**
 * Constructores de ruta para cada endpoint del backend, agrupados por
 * funcionalidad. Este es el unico archivo que hay que corregir si una ruta
 * termina en un lugar distinto al esperado.
 */
export const endpoints = {
  auth: {
    signup: () => "/api/v1/signup",
    login: () => "/api/v1/auth/login",
    logout: () => "/api/v1/auth/logout",
    /** Rota el refresh token (cookie httpOnly) y emite un par nuevo. 204 o 401. */
    refresh: () => "/api/v1/auth/refresh",
    /** No verificado: GET /api/v1/auth/me todavia no existe en el backend. */
    me: () => "/api/v1/auth/me",
  },
  platform: {
    /** GET lista; POST crea. */
    plans: () => "/api/v1/platform/plans",
    /** PUT: nombre, precio y limites. El codigo no cambia. */
    plan: (code: string) => `/api/v1/platform/plans/${encodeURIComponent(code)}`,
    overview: () => "/api/v1/platform/overview",
    /** GET paginado: `search`, `active`, `plan`, `page`, `size`, `sort` (name, createdAt). */
    tenants: () => "/api/v1/platform/tenants",
    tenant: (tenantId: string) => `/api/v1/platform/tenants/${tenantId}`,
    /** PATCH `{ active }`: desactivar revoca todas las sesiones del restaurante. */
    tenantStatus: (tenantId: string) => `/api/v1/platform/tenants/${tenantId}/status`,
    /** PUT `{ planCode }`: rechaza con 409 si el uso actual no cabe en el plan. */
    tenantPlan: (tenantId: string) => `/api/v1/platform/tenants/${tenantId}/plan`,
    /** GET; query params `period` (24h, 7d, 30d) y `environment` (production, all). */
    telemetry: () => "/api/v1/platform/telemetry",
  },
  /** Configuracion del restaurante de la sesion; sin id en la ruta. GET y PATCH, solo ADMIN. */
  settings: {
    detail: () => "/api/v1/settings",
    update: () => "/api/v1/settings",
  },
  // El backend no expone GET por id para mesas, categorias ni productos:
  // esas colecciones se leen completas y se filtran en el cliente.
  tables: {
    list: () => "/api/v1/tables",
    create: () => "/api/v1/tables",
    /** PUT: corrige numero/capacidad. PATCH: da de alta o de baja. Mismo path. */
    update: (tableId: string) => `/api/v1/tables/${tableId}`,
    updateStatus: (tableId: string) => `/api/v1/tables/${tableId}`,
  },
  categories: {
    list: () => "/api/v1/categories",
    create: () => "/api/v1/categories",
    update: (categoryId: string) => `/api/v1/categories/${categoryId}`,
  },
  products: {
    list: () => "/api/v1/products",
    create: () => "/api/v1/products",
    /** PUT: corrige nombre/descripcion/precio/categoria. PATCH: alta o baja. */
    update: (productId: string) => `/api/v1/products/${productId}`,
    updateStatus: (productId: string) => `/api/v1/products/${productId}`,
  },
  users: {
    list: () => "/api/v1/users",
    create: () => "/api/v1/users",
    updateStatus: (userId: string) => `/api/v1/users/${userId}`,
  },
  orders: {
    /** GET paginado: `?open=true` o `?status`, mas `page`, `size` (max 100) y `sort`. */
    list: () => "/api/v1/orders",
    open: () => "/api/v1/orders",
    detail: (orderId: string) => `/api/v1/orders/${orderId}`,
    items: (orderId: string) => `/api/v1/orders/${orderId}/items`,
    item: (orderId: string, itemId: string) => `/api/v1/orders/${orderId}/items/${itemId}`,
    sendToKitchen: (orderId: string) => `/api/v1/orders/${orderId}/send-to-kitchen`,
    checkout: (orderId: string) => `/api/v1/orders/${orderId}/checkout`,
    mercadopagoPreference: (orderId: string) => `/api/v1/orders/${orderId}/mercadopago/preference`,
    paymentStatus: (orderId: string) => `/api/v1/orders/${orderId}/payment-status`,
    mercadopagoSync: (orderId: string) => `/api/v1/orders/${orderId}/mercadopago/sync`,
    mercadopagoSimulate: (orderId: string) => `/api/v1/orders/${orderId}/mercadopago/simulate-approval`,
    cancel: (orderId: string) => `/api/v1/orders/${orderId}/cancel`,
  },
  kitchen: {
    orders: () => "/api/v1/kitchen/orders",
    itemStatus: (itemId: string) => `/api/v1/kitchen/items/${itemId}/status`,
  },
  /** Handshake STOMP sobre WebSocket; `next.config.ts` lo reenvia al backend. */
  realtime: {
    channel: () => "/ws",
  },
  tickets: {
    detail: (ticketId: string) => `/api/v1/tickets/${ticketId}`,
    pdf: (ticketId: string) => `/api/v1/tickets/${ticketId}/pdf`,
    /** El folio va como query param (?folio=...), no como segmento de ruta. */
    byFolio: () => "/api/v1/tickets",
  },
  sales: {
    /** GET; acepta los query params opcionales `from`/`to` (fechas ISO). */
    history: () => "/api/v1/sales",
  },
  cashSessions: {
    list: () => "/api/v1/cash-sessions",
    detail: (sessionId: string) => `/api/v1/cash-sessions/${sessionId}`,
    open: () => "/api/v1/cash-sessions",
    close: (sessionId: string) => `/api/v1/cash-sessions/${sessionId}/close`,
    forceClose: (sessionId: string) => `/api/v1/cash-sessions/${sessionId}/force-close`,
    movements: (sessionId: string) => `/api/v1/cash-sessions/${sessionId}/movements`,
  },
  analytics: {
    /** GET; acepta los query params opcionales `from`/`to` (fechas ISO). Default: ultimos 7 dias. */
    summary: () => "/api/v1/analytics",
    /** GET: pronostico de la proxima semana, horas pico y alertas (modelo local). */
    insights: () => "/api/v1/analytics/insights",
  },
  inventory: {
    items: () => "/api/v1/inventory/items",
    createItem: () => "/api/v1/inventory/items",
    /** PUT: corrige nombre/unidad/minimo/costo. PATCH: alta o baja. Mismo path. */
    updateItem: (itemId: string) => `/api/v1/inventory/items/${itemId}`,
    updateItemStatus: (itemId: string) => `/api/v1/inventory/items/${itemId}`,
    /** GET; acepta `from`/`to` (fechas ISO) e `itemId`. Default: hoy. */
    movements: () => "/api/v1/inventory/movements",
    registerMovement: () => "/api/v1/inventory/movements",
  },
  waiterCalls: {
    /** GET: llamadas al mesero sin atender del restaurante de la sesion. */
    pending: () => "/api/v1/waiter-calls",
    /** DELETE: marca como atendida la llamada de esa mesa para todos los meseros. */
    acknowledge: (tableId: string) => `/api/v1/waiter-calls/${tableId}`,
  },
  publicMenu: {
    catalog: (slug: string) => `/api/v1/public/${slug}/catalog`,
    /** GET: nombre del restaurante y números de sus mesas activas, para `/m/{slug}`. */
    tables: (slug: string) => `/api/v1/public/${slug}/tables`,
    sendOrder: (slug: string, tableNumber: string | number) =>
      `/api/v1/public/${slug}/tables/${tableNumber}/orders`,
    callWaiter: (slug: string, tableNumber: string | number) =>
      `/api/v1/public/${slug}/tables/${tableNumber}/call-waiter`,
    /** POST: avisa al mesero que la mesa pide la cuenta; exige comanda abierta. */
    requestBill: (slug: string, tableNumber: string | number) =>
      `/api/v1/public/${slug}/tables/${tableNumber}/request-bill`,
    tableOrder: (slug: string, tableNumber: string | number) =>
      `/api/v1/public/${slug}/tables/${tableNumber}/order`,
    /** GET: avance y tiempo estimado del pedido con su token publico. */
    tracking: (slug: string, token: string) => `/api/v1/public/${slug}/orders/${token}`,
    /** GET sin sesion: estado publico de la plataforma para /status. */
    status: () => "/api/v1/public/status",
    mercadopagoPreference: (slug: string, tableNumber: string | number) =>
      `/api/v1/public/${slug}/tables/${tableNumber}/mercadopago/preference`,
    paymentStatus: (slug: string, tableNumber: string | number) =>
      `/api/v1/public/${slug}/tables/${tableNumber}/payment-status`,
    mercadopagoSync: (slug: string, tableNumber: string | number) =>
      `/api/v1/public/${slug}/tables/${tableNumber}/mercadopago/sync`,
    mercadopagoSimulate: (slug: string, tableNumber: string | number) =>
      `/api/v1/public/${slug}/tables/${tableNumber}/mercadopago/simulate-approval`,
  },
  webhooks: {
    mercadopago: () => "/api/v1/webhooks/mercadopago",
  },
};
