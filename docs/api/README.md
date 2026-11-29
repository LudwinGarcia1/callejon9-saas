# API de Callejón 9 para el frontend

Guía para quien construye o despliega un frontend contra el backend. El contrato completo, con cada cuerpo y respuesta, está en [`openapi.json`](openapi.json) (OpenAPI 3). Se puede abrir en <https://editor.swagger.io> o importar en Postman o Insomnia.

## Verificar y actualizar el contrato

La prueba `OpenApiConfigTest` consulta `/v3/api-docs` con Springdoc y el perfil de pruebas. Genera `backend/target/openapi.json` con claves ordenadas y compara el resultado con el contrato versionado. Maven `verify` ejecuta la comprobación y Jenkins conserva la exportación para revisar diferencias.

Desde `backend`, con Java 21 y Docker para PostgreSQL de pruebas, ejecuta:

```powershell
.\mvnw.cmd -B "-Dtest=OpenApiConfigTest" test
```

Para actualizar el contrato tras un cambio intencional:

```powershell
.\mvnw.cmd -B "-Dtest=OpenApiConfigTest" "-Dopenapi.update=true" test
git diff -- ../docs/api/openapi.json
.\mvnw.cmd -B verify
```

Si el entorno de pruebas usa una base externa preparada, añade los parámetros indicados en el [README raíz](../../README.md). Incluye el cambio del contrato en el mismo PR que modifica la API. Declara si el cambio es compatible. Una ruta agregada que conserva las existentes suele ser compatible. Eliminar una ruta, cambiar la forma de una respuesta o volver obligatorio un dato antes opcional puede romper consumidores. En ese caso, explica la ruta o esquema, los consumidores afectados y la migración en el PR.

Para explorar y probar la API en el navegador, usa Swagger UI:

- **Local:** `http://localhost:8080/swagger-ui.html`
- **Azure:** `https://app-callejon9-api-prod-3878c6.azurewebsites.net/swagger-ui.html`. Solo responde con el backend encendido y la variable de Terraform `swagger_enabled = true` (ver `infra/terraform/azure-backend/README.md`).

Ahí "Try it out" funciona sin pegar tokens: ejecuta `POST /api/v1/auth/login` y las demás rutas usan las cookies que deja.

## Dónde está el backend

| Entorno | Origen | Nota |
|---|---|---|
| Local | `http://localhost:8080` | Arranque en el `README.md` raíz. Swagger UI en `http://localhost:8080/swagger-ui.html` |
| Azure (producción) | `https://app-callejon9-api-prod-3878c6.azurewebsites.net` | Base de datos real. Puede estar apagado para ahorrar crédito: ver `infra/terraform/azure-backend/README.md` |

## Cómo se conecta el frontend

El navegador **nunca** llama al origen del backend. Llama rutas relativas `/api/v1/*` en el mismo dominio del frontend, y el servidor del frontend las reenvía al backend. En este repositorio lo hacen los rewrites de `frontend/next.config.ts` con la variable `BACKEND_ORIGIN`:

```powershell
cd frontend
$env:BACKEND_ORIGIN = "https://app-callejon9-api-prod-3878c6.azurewebsites.net"
pnpm dev
```

Para publicar el frontend hace falta una plataforma que ejecute el servidor de Next.js (Vercel, Netlify o Render), con `BACKEND_ORIGIN` definido al compilar. Un hosting estático no sirve, porque no puede reenviar las peticiones. Después hay que poner el dominio público del frontend en `frontend_origin` de Terraform (ver el README de Azure).

## Sesión

- **El login no devuelve un token.** `POST /api/v1/auth/login` responde con el usuario y deja dos cookies `httpOnly`, `Secure` y `SameSite=Strict`: `access_token` (15 minutos) y `refresh_token`. El navegador las envía solo. No hay header `Authorization: Bearer`, y el token no se guarda en `localStorage` ni en JavaScript.
- **Cuando una petición responde `401`,** se llama una sola vez a `POST /api/v1/auth/refresh`. Si responde `204`, se repite la petición original; si responde `401`, la sesión terminó y hay que volver al login.
- **`GET /api/v1/auth/me`** devuelve el usuario, su rol y su restaurante. Sirve para restaurar la sesión al recargar la página, e incluye `timezone`: el ID IANA con el que el restaurante corta sus días (CAL-19).
- **El restaurante lo decide el backend.** Sale de la cookie firmada; ninguna ruta acepta `tenant_id` del cliente.
- **Un login incorrecto** responde `401` sin cuerpo: no indica si falló el restaurante, el correo o la contraseña.

## Errores

Los errores siguen RFC 7807 (`application/problem+json`): `title`, `status` y `detail`. En las validaciones, la propiedad `errors` trae el detalle por campo. Los más comunes:

| Código | Cuándo |
|---|---|
| `400` | Cuerpo inválido o campos que no pasan la validación |
| `422` | Pago inválido al cobrar |
| `401` | Sin sesión o sesión vencida |
| `403` | El rol no tiene permiso |
| `404` | No existe en este restaurante |
| `409` | Conflicto de estado o duplicado |
| `429` | Demasiados intentos; trae `Retry-After` en segundos |

## Paginación

`GET /orders` y `GET /sales` son paginados (CAL-16). Ambos usan el mismo contrato, `PageResponse<T>`:

```jsonc
{ "content": [ /* filas */ ], "page": 0, "size": 20, "totalElements": 57, "totalPages": 3 }
```

| Parámetro | Valor | Por defecto |
|---|---|---|
| `page` | Desde 0 | `0` |
| `size` | De 1 a 100 | `20` |
| `sort` | `campo` o `campo,asc` / `campo,desc`. `/orders`: `openedAt`, `folio`, `total`. `/sales`: `createdAt`, `total` | La más reciente primero |

- **Fuera de rango se rechaza:** un `size` fuera de 1–100, una página negativa o un `sort` fuera de la lista responden `400` con `title: "Paginacion invalida"`. No se recorta en silencio.
- **Órdenes abiertas:** `GET /orders?open=true` devuelve solo `NEW`, `SENT` y `READY`; es lo que usan mesero, caja y la app móvil. `status` y `open` no se combinan (`400`).
- **Historial de ventas:** en `/sales`, `sales` es la página; `summary` y `paymentMix` cubren el rango completo, no la página.
- **Conteos por restaurante:** `totalElements` y `totalPages` cuentan solo filas del restaurante de la sesión (RLS).
- **Desempate:** el orden siempre agrega `id` como desempate, así que recorrer las páginas no repite ni salta filas.

`openapi.json` solo describe las respuestas exitosas. En dos rutas difiere del comportamiento real: `refresh` y `logout` responden `204`, aunque el archivo dice `200`.

## Endpoints

Todas las rutas cuelgan de `/api/v1`. Los roles son `ADMIN`, `WAITER` (mesero), `CASHIER` (caja), `KITCHEN` (cocina) y `SUPER_ADMIN` (plataforma). "Pública" significa sin sesión. La columna de roles sale de `backend/src/test/resources/security/authorization-contract.json`, el contrato que verifican las pruebas.

### Alta y sesión

| Método | Ruta | Cuerpo | Respuesta | Roles |
|---|---|---|---|---|
| POST | `/signup` | `SignupRequest` | `201 SignupResponse` | Pública. 5 altas por hora por IP |
| POST | `/auth/login` | `LoginRequest` | `200 LoginResponse` + cookies | Pública |
| POST | `/auth/refresh` | — | `204` + cookies nuevas | Pública (usa la cookie `refresh_token`) |
| GET | `/auth/me` | — | `200 MeResponse` | Cualquier sesión |
| POST | `/auth/logout` | — | `204`, borra las cookies | Cualquier sesión |

Ejemplos de cuerpo:

```json
// POST /api/v1/signup. planCode: FREE, PRO o PREMIUM.
// slug: minúsculas, números y guiones (3 a 80). password: mínimo 10 caracteres.
{ "restaurantName": "Tacos Don Pepe", "slug": "tacos-don-pepe", "adminEmail": "admin@ejemplo.com",
  "adminFullName": "Pepe López", "password": "<contraseña>", "planCode": "FREE" }

// POST /api/v1/auth/login
{ "slug": "tacos-don-pepe", "email": "admin@ejemplo.com", "password": "<contraseña>" }
```

### Mesas

| Método | Ruta | Cuerpo / parámetros | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/tables` | `?includeInactive` | `200 TableResponse[]` | ADMIN, WAITER, CASHIER, KITCHEN |
| POST | `/tables` | `CreateTableRequest` | `201 TableResponse` | ADMIN |
| PUT | `/tables/{id}` | `UpdateTableRequest` (número, capacidad) | `200 TableResponse` | ADMIN |
| PATCH | `/tables/{id}` | `UpdateTableActiveRequest` (alta o baja) | `200 TableResponse` | ADMIN |
| POST | `/tables/{id}/status` | `UpdateTableStatusRequest` | `200 TableResponse` | ADMIN, WAITER |

### Catálogo

| Método | Ruta | Cuerpo / parámetros | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/categories` | — | `200 CategoryResponse[]` | ADMIN, WAITER, CASHIER, KITCHEN |
| POST | `/categories` | `CreateCategoryRequest` | `201 CategoryResponse` | ADMIN |
| PUT | `/categories/{id}` | `UpdateCategoryRequest` | `200 CategoryResponse` | ADMIN |
| GET | `/products` | `?categoryId&includeInactive` | `200 ProductResponse[]` | ADMIN, WAITER, CASHIER, KITCHEN |
| POST | `/products` | `CreateProductRequest` | `201 ProductResponse` | ADMIN |
| PUT | `/products/{id}` | `UpdateProductRequest` | `200 ProductResponse` | ADMIN |
| PATCH | `/products/{id}` | `UpdateProductStatusRequest` (alta o baja) | `200 ProductResponse` | ADMIN |

No hay `GET` por id para mesas, categorías ni productos: se lee la colección y se filtra en el cliente.

`ProductResponse` lleva las marcas `vegetarian` y `spicy`, que el menú QR muestra y filtra. Se fijan con `CreateProductRequest` y `UpdateProductRequest`. En un `PUT`, una marca que no viaja conserva su valor, para que un cliente que no las conoce no las borre. El menú QR (`GET /public/{slug}/catalog`) agrega `popularProductIds`: los 5 productos activos con más unidades en ventas completadas de los últimos 30 días, el más vendido primero. Es una lista vacía si el restaurante aún no tiene ventas.

La portada del QR (`/m/{slug}`) usa `GET /public/{slug}/tables`, que devuelve `PublicRestaurantTablesResponse`: el nombre del restaurante y los números de sus mesas activas, de menor a mayor. No expone estado, capacidad ni mesero. Si el slug no existe, responde `404`.

### Órdenes y cobro

| Método | Ruta | Cuerpo / parámetros | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/orders` | `?status` u `?open=true`, más `page`, `size`, `sort` (ver «Paginación») | `200 PageResponse<OrderSummaryResponse>` | ADMIN, WAITER, CASHIER |
| POST | `/orders` | `OpenOrderRequest` | `201 OrderResponse` | ADMIN, WAITER |
| GET | `/orders/{id}` | — | `200 OrderResponse` | ADMIN, WAITER, CASHIER |
| POST | `/orders/{id}/items` | `AddOrderItemsRequest` | `200 OrderResponse` | ADMIN, WAITER |
| DELETE | `/orders/{id}/items/{itemId}` | — | `200 OrderResponse` | ADMIN, WAITER |
| POST | `/orders/{id}/send-to-kitchen` | — | `200 OrderResponse` | ADMIN, WAITER |
| POST | `/orders/{id}/cancel` | — | `200 OrderResponse` | ADMIN, WAITER |
| POST | `/orders/{id}/checkout` | `CheckoutRequest` | `201 TicketResponse` | ADMIN, CASHIER |

Quitar un producto (`DELETE …/items/{itemId}`) solo se permite mientras la orden está en `NEW`, es decir, antes de enviarla a cocina. Después responde `409`. Las reglas son las mismas que al agregar: un mesero solo toca sus propias órdenes (`403`), y un `itemId` que no pertenece a la orden da `404`. La ruta se agregó a mano a `openapi.json` el 2026-10-28 (CAL-151), con el formato del export.

El checkout requiere un turno abierto para el usuario autenticado. Sin turno responde `422`; la venta queda asociada al turno al que pertenece el cajero.

### Turnos de caja

| Método | Ruta | Cuerpo / parámetros | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/cash-sessions` | — | `200 CashSessionListResponse` | ADMIN (restaurante), CASHIER (propias) |
| GET | `/cash-sessions/{id}` | — | `200 CashSessionResponse` | ADMIN, dueño CASHIER |
| POST | `/cash-sessions` | `OpenCashSessionRequest` | `201 CashSessionResponse` | ADMIN, CASHIER |
| POST | `/cash-sessions/{id}/close` | `CloseCashSessionRequest` | `200 CashSessionResponse` | dueño ADMIN, CASHIER |
| POST | `/cash-sessions/{id}/force-close` | `CloseCashSessionRequest` con motivo | `200 CashSessionResponse` | ADMIN |
| POST | `/cash-sessions/{id}/movements` | `CashMovementRequest` con motivo obligatorio | `201 CashSessionResponse` | ADMIN, CASHIER dueño |

El resumen de efectivo suma el fondo inicial, el efectivo recibido menos el cambio, los depósitos y resta los retiros. Los pagos con tarjeta y transferencia aparecen en el resumen por método, pero no aumentan el cajón.

### Cocina

| Método | Ruta | Cuerpo | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/kitchen/orders` | — | `200 KitchenOrderResponse[]` | ADMIN, KITCHEN |
| POST | `/kitchen/items/{itemId}/status` | `UpdateKitchenItemStatusRequest` | `200 KitchenItemResponse` | ADMIN, KITCHEN; WAITER solo `DELIVERED` |

### Llamadas al mesero

| Método | Ruta | Cuerpo | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/waiter-calls` | — | `200 WaiterCallResponse[]`, la más reciente primero | ADMIN, WAITER |
| DELETE | `/waiter-calls/{tableId}` | — | `204`; idempotente | ADMIN, WAITER |

El comensal llama con `POST /public/{slug}/tables/{tableNumber}/call-waiter` y pide la cuenta con `POST /public/{slug}/tables/{tableNumber}/request-bill`. Pedir la cuenta exige una comanda abierta en la mesa; sin ella responde `409` y no avisa a nadie. Cada `WaiterCallResponse` lleva `reason`: `WAITER` si la mesa llama al mesero y `BILL` si pide la cuenta.

El aviso se publica en `/topic/tenant.{id}.waiter-calls` y además queda pendiente, uno por mesa, hasta que alguien lo marca como atendido o pasan 15 minutos. Si una mesa que pidió la cuenta vuelve a tocar la campana, el aviso sigue siendo `BILL`. Las pantallas que no estaban conectadas lo recuperan con `GET /waiter-calls`. Los avisos pendientes viven en memoria del backend: un reinicio los borra.

### Tickets, ventas y reportes

| Método | Ruta | Parámetros | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/tickets/{id}` | — | `200 TicketResponse` | ADMIN, CASHIER |
| GET | `/tickets` | `?folio` (obligatorio) | `200 TicketResponse` | ADMIN, CASHIER |
| GET | `/tickets/{id}/pdf` | — | `200 application/pdf` | ADMIN, CASHIER |
| GET | `/sales` | `?from&to`, más `page`, `size`, `sort` (ver «Paginación») | `200 SalesHistoryResponse` (`sales` es una página) | ADMIN, CASHIER |
| GET | `/analytics` | `?from&to` | `200 AnalyticsResponse` | ADMIN |

`from` y `to` son días de calendario en la zona del restaurante (`/settings`), no en UTC. Cambiar la zona reinterpreta el historial en la siguiente consulta; los instantes guardados no se modifican.

### Inventario

| Método | Ruta | Cuerpo / parámetros | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/inventory/items` | `?includeInactive` | `200 InventoryItemResponse[]` | ADMIN, KITCHEN |
| POST | `/inventory/items` | `CreateInventoryItemRequest` | `201 InventoryItemResponse` | ADMIN |
| PUT | `/inventory/items/{id}` | `UpdateInventoryItemRequest` | `200 InventoryItemResponse` | ADMIN |
| PATCH | `/inventory/items/{id}` | `UpdateInventoryItemStatusRequest` (alta o baja) | `200 InventoryItemResponse` | ADMIN |
| GET | `/inventory/movements` | `?from&to&itemId` | `200 InventoryMovementRow[]` | ADMIN, KITCHEN |
| POST | `/inventory/movements` | `RegisterMovementRequest` | `201 RegisteredMovementResponse` | ADMIN, KITCHEN |

### Usuarios y plataforma

| Método | Ruta | Cuerpo | Respuesta | Roles |
|---|---|---|---|---|
| GET | `/users` | — | `200 UserResponse[]` | ADMIN |
| POST | `/users` | `CreateUserRequest` | `201 UserResponse` | ADMIN |
| PATCH | `/users/{id}` | `UpdateUserStatusRequest` (alta o baja) | `200 UserResponse` | ADMIN |
| GET | `/platform/plans` | — | `200 PlanView[]` | SUPER_ADMIN |
| GET | `/settings` | — | `200 RestaurantSettingsResponse` | ADMIN |
| PATCH | `/settings` | `UpdateRestaurantSettingsRequest` (`timezone`, ID IANA geográfico como `America/Cancun`) | `200 RestaurantSettingsResponse`; `400` si la zona no existe, es un offset fijo (`-05:00`, `Etc/GMT+5`) o un alias heredado (`EST`) | ADMIN |

Los campos de cada `…Request` y `…Response` están en `components.schemas` de `openapi.json`. En el frontend existente, las rutas están en `frontend/src/lib/endpoints.ts` y los tipos, en `frontend/src/lib`.

## Para probar

- **Con el backend local:** crea un restaurante con `/signup`, o llena la base con un restaurante de ejemplo, su personal, su carta y comandas usando `.\scripts\seed-demo.ps1`.
- **Contra Azure:** es la base de producción real. Cada quien crea su propio restaurante de prueba con `/signup`, y la cuenta del super-administrador no se comparte.
