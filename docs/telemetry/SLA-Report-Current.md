# Reporte Consolidado de Cumplimiento de Nivel de Servicio (SLA)
> **Generado:** 2026-12-02 23:39:19  
> **Ventana auditada:** `2026-11-29T23:11:56.617970+00:00` a `2026-12-03T00:07:37.947333+00:00` (2821 muestras totales · 1789 operativas · 1032 en apagado controlado)  
> **Acuerdo de referencia:** `SLA-2026-RESTOHUB-001` · RestoHub SaaS (`docs/entregas/SLA_RestoHub.pdf`)  
> **Infraestructura:** Backend Azure App Service `B1` (Central US) + PostgreSQL Flexible Server con RLS · Frontend Azure App Service `F1` (West US 3)

---

## 1. Métricas de Cumplimiento por Componente

| Servicio Evaluado | Muestras Operativas | Apagado Controlado (`403`) | Disponibilidad Operativa | Disponibilidad Bruta | p50 (UP) | p95 (UP) | p99 (UP) | Errores 5xx | Estado SLA |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **Backend-API-Health** | 378 (368 OK) | 1032 | **97.35%** | 26.10% | 431.9 ms | **1638.8 ms** | 7180.7 ms | 0.00% | ⚠️ OBSERVACIÓN |
| **Frontend-Produccion** | 1411 (1400 OK) | 0 | **99.22%** | 99.22% | 396.7 ms | **1410.4 ms** | 3234.9 ms | 0.00% | ⚠️ OBSERVACIÓN |

> **Nota metodológica sobre exclusiones:** Las muestras con `HTTP 403 Site Disabled` corresponden al apagado deliberado del entorno de pruebas/demo mediante `scripts/azure-backend-power.ps1 -Action Stop` para conservar créditos académicos de Azure for Students. Se reportan por separado de las muestras operativas activas para mantener trazabilidad total.

---

## 2. Gestión del Presupuesto de Error (*Error Budget*)

* **Presupuesto Total del SLA (99.5% en mes de 30 días):** 216.0 minutos de indisponibilidad admisible.
* **Presupuesto Total del SLO interno (99.8% mensual):** 86.4 minutos de margen interno.
* **Incidencias operativas detectadas (excluyendo apagado controlado):** **21** muestras fallidas (principalmente timeouts/DNS del cliente sonda local; **0** errores HTTP 5xx).
* **Minutos de error budget consumidos (estimados):** **10.5 minutos** (4.9% del presupuesto SLA).
* **Margen restante para el SLA:** **205.5 minutos** (95.1% íntegro).
* **Margen restante para el SLO:** **75.9 minutos** (87.8% íntegro).

---

## 3. Conclusión de Auditoría y Acciones de Mejora

Durante la ventana operativa auditada (excluyendo los apagados controlados de ahorro de créditos), **RestoHub SaaS** registró una disponibilidad operativa de **98.83%** (disponibilidad bruta incluyendo apagados: **62.67%**), **0.00% de errores HTTP 5xx**, `p50` de **401.4 ms** y `p95` de **1447.3 ms**. El resultado queda ligeramente por debajo de la meta contractual de disponibilidad (99.5%) y **requiere acciones correctivas** en latencia `p95` (< 800 ms) antes de activar el SLA comercial.

### Hallazgos y propuestas de mejora derivadas de la telemetría real

1. **Migrar el Frontend de App Service Plan `F1` (West US 3) a `B1` con `Always On` en Central US:** elimina los *cold starts* y la latencia inter-región hacia el backend (requisito explícito en la Sección 3.2 de `SLA_RestoHub.pdf`).
2. **Activar pruebas estándar multi-región en Azure Application Insights (`CAL-57`):** sustituye la sonda desde un solo equipo local (donde cortes de DNS/red local generan falsos positivos `status_code=0`) por medición desde 3 regiones con regla de 2 de 3.
3. **Redesplegar el Frontend con trazas/logs de Sentry activos y source maps (`SENTRY_AUTH_TOKEN`):** el backend ya reporta errores, trazas, logs y métricas de negocio a `restohub.sentry.io`; falta actualizar la compilación web publicada.
4. **Ejecutar el ensayo formal de restauración PostgreSQL (`CAL-58`):** validar empíricamente el objetivo `RTO ≤ 4 h` y la comprobación `scripts/verify-rls.sql` tras restauración.

---

## 4. Limitaciones Técnicas, Operativas y Condiciones de la Medición

| Categoría | Limitación verificada (2026-12-02) | Impacto en el SLA | Mitigación / Paso a producción |
|---|---|---|---|
| **Crédito y regiones Azure for Students** | Crédito académico limitado; política regional bloquea `mexicocentral` (solo regiones de EE. UU.). | RTT base México–EE. UU. (~100–350 ms) y ventanas de apagado controlado (`403 Site Disabled`). | Suscripción comercial en región cercana sin apagados programados. |
| **Plan F1 en Frontend (`restohub`)** | Sin SLA de Microsoft, *cold start* tras ~20 min, 60 min CPU/día, 165 MB/día y 15 reinicios/día (`WPStopRequests`). | Eleva `p95` en proxy `/api/v1/*` y genera timeouts tras inactividad. | Escalar a App Service Plan `B1` con `Always On` en `centralus` (`infra/terraform/azure-frontend`). |
| **Tope de telemetría y sonda local** | Log Analytics / Application Insights topados a `0.1 GB/día`; medición actual desde 1 cliente (`scripts/synthetic-monitor.py`). | Cortes de red/DNS local registran `status_code=0` como caída; ingesta limitada bajo carga sostenida. | Activar pruebas multi-región (3 regiones, regla 2 de 3) y alertas en `monitoring.tf` (`CAL-57`). |
| **Cuota gratuita de Sentry y build web** | Plan gratuito limita eventos/trazas mensuales; la web publicada se compiló antes de trazas/logs y sin `SENTRY_AUTH_TOKEN`. | Muestreo al 10 % en operación normal (100 % temporal en demo); stack traces web minificados. | Redesplegar web desde `main` con Docker + `-SentryDsn` + `SENTRY_AUTH_TOKEN`. |
| **Restore PostgreSQL (`CAL-58`) y marco legal (`HUECO-LEG-02`)** | Respaldos automáticos de 7 días activos, pero sin simulacro cronometrado de restore ni validación jurídica comercial. | `RTO ≤ 4 h` estimado por plataforma; términos pendientes de firma legal. | Ejecutar restore temporal + `scripts/verify-rls.sql` (`CAL-58`) y revisión jurídica (`CAL-69`). |
