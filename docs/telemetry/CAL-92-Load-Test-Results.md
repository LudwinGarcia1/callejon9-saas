# Evidencia de Pruebas de Carga y Rendimiento (CAL-92)
> **Fecha de ejecución:** 2026-12-02 18:07:31  
> **Entorno evaluado:** Backend Azure App Service `B1` (Central US) + PostgreSQL Flexible Server (RLS) · Frontend Azure App Service `F1` (West US 3)  
> **Parámetros:** Concurrencia = 5 hilos simultáneos | Peticiones medidas = 40 | Warmup previo = Sí (1 req/endpoint)  
> **Resumen global:** 40/40 exitosas (100.0%) · Errores 5xx: 0 · Throughput: 2.94 req/s · p95 global: 3452.2 ms

## 1. Tabla de Percentiles Reales frente a Compromisos del SLA (Sección 04)

| Ruta / Transacción Crítica | Éxito | 5xx | p50 (Mediana) | p95 Real | p99 Real | Umbral SLA | Estado |
|---|---:|---:|---:|---:|---:|---|---|
| `API Readiness (/actuator/health/readiness)` | 10/10 (100%) | 0 | 969.6 ms | **1480.9 ms** | 1549.6 ms | p95 < 800 ms · p99 < 2000 ms | ⚠️ OBSERVACIÓN |
| `Backend Catalog Directo (/api/v1/public/pruebas/catalog)` | 10/10 (100%) | 0 | 2223.1 ms | **2637.4 ms** | 2855.0 ms | p95 < 800 ms · p99 < 2000 ms | ⚠️ OBSERVACIÓN |
| `Frontend Proxy Catalog (/api/v1/public/pruebas/catalog)` | 10/10 (100%) | 0 | 2305.6 ms | **3881.8 ms** | 3896.8 ms | p95 < 800 ms · p99 < 2000 ms | ⚠️ OBSERVACIÓN |
| `Web Login (/login)` | 10/10 (100%) | 0 | 391.7 ms | **1275.8 ms** | 1330.5 ms | p95 < 800 ms · p99 < 2000 ms | ⚠️ OBSERVACIÓN |

### Registro de Warmup previo (no incluido en percentiles)

| Endpoint | Resultado Warmup | Latencia inicial |
|---|---|---:|
| `API Readiness (/actuator/health/readiness)` | HTTP 200 | 1621.6 ms |
| `Backend Catalog Directo (/api/v1/public/pruebas/catalog)` | HTTP 200 | 1490.7 ms |
| `Frontend Proxy Catalog (/api/v1/public/pruebas/catalog)` | HTTP 200 | 1719.1 ms |
| `Web Login (/login)` | HTTP 200 | 1545.6 ms |

## 2. Diagnóstico y Conclusiones Basadas en Evidencia

1. **Cumplimiento parcial bajo infraestructura actual:** **0 de 4** endpoints cumplieron el objetivo `p95 < 800 ms` (`ninguno`), mientras que **4** quedaron en observación (`API Readiness (/actuator/health/readiness), Backend Catalog Directo (/api/v1/public/pruebas/catalog), Frontend Proxy Catalog (/api/v1/public/pruebas/catalog), Web Login (/login)`).
2. **Cero errores 5xx bajo concurrencia:** Se completaron **40/40** solicitudes con **0 errores 5xx**. Las consultas al catálogo público multi-tenant con Row Level Security (`/api/v1/public/pruebas/catalog`) mantuvieron el aislamiento por `tenant_id` sin bloqueos ni fallos internos.
3. **Causa raíz de la sobrecarga en el proxy web:** El frontend (`restohub`) opera actualmente en App Service Plan **`F1` en West US 3**, mientras el backend opera en **`B1` en Central US**. Cada llamada vía proxy `/api/v1/*` agrega salto inter-región y riesgo de *cold start* en `F1` — exactamente la restricción documentada en la Sección 3.2 del `SLA_RestoHub.pdf`.
4. **Supuestos y límites de la prueba:** Medición ejecutada desde un cliente externo en México hacia Azure (incluye RTT de internet público) sobre endpoints de lectura/salud sin datos personales ni secretos. Esta línea base no certifica capacidad comercial pico hasta migrar el frontend a `B1` en Central US y ejecutar escenarios autenticados completos con `scripts/k6/load-test.js`.
