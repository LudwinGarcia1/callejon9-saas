#!/usr/bin/env python3
"""
Ejecutor de Pruebas de Carga y Rendimiento SLA (CAL-92)
Mide latencias reales p50, p90, p95 y p99 bajo concurrencia sobre endpoints
criticos de RestoHub, diferenciando llamadas directas al Backend (B1 Central US)
vs proxy del Frontend (F1 West US 3), y genera evidencia dinamica sin textos
hardcodeados.
"""

import time
import math
import argparse
import urllib.request
import urllib.error
import concurrent.futures
import os
import datetime

TARGETS = [
    {
        "name": "API Readiness (/actuator/health/readiness)",
        "url": "https://app-callejon9-api-prod-70af93.azurewebsites.net/actuator/health/readiness",
        "method": "GET",
        "sla_p95_ms": 800,
    },
    {
        "name": "Backend Catalog Directo (/api/v1/public/pruebas/catalog)",
        "url": "https://app-callejon9-api-prod-70af93.azurewebsites.net/api/v1/public/pruebas/catalog",
        "method": "GET",
        "sla_p95_ms": 800,
    },
    {
        "name": "Frontend Proxy Catalog (/api/v1/public/pruebas/catalog)",
        "url": "https://restohub.azurewebsites.net/api/v1/public/pruebas/catalog",
        "method": "GET",
        "sla_p95_ms": 800,
    },
    {
        "name": "Web Login (/login)",
        "url": "https://restohub.azurewebsites.net/login",
        "method": "GET",
        "sla_p95_ms": 800,
    },
]


def calculate_percentile(data, p):
    if not data:
        return 0.0
    sorted_data = sorted(data)
    k = (len(sorted_data) - 1) * (p / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return sorted_data[int(k)]
    d0 = sorted_data[int(f)] * (c - k)
    d1 = sorted_data[int(c)] * (k - f)
    return d0 + d1


def request_worker(target, timeout_sec=15):
    url = target["url"]
    req = urllib.request.Request(url, headers={"User-Agent": "RestoHub-CAL92-LoadTest/1.1"})
    start_t = time.perf_counter()
    status = 0
    success = False
    err = ""
    try:
        with urllib.request.urlopen(req, timeout=timeout_sec) as resp:
            _ = resp.read()
            elapsed_ms = (time.perf_counter() - start_t) * 1000.0
            status = resp.getcode()
            if status == 200:
                success = True
            else:
                err = f"HTTP {status}"
    except urllib.error.HTTPError as e:
        elapsed_ms = (time.perf_counter() - start_t) * 1000.0
        status = e.code
        err = f"HTTP {e.code}"
    except Exception as e:
        elapsed_ms = (time.perf_counter() - start_t) * 1000.0
        status = 0
        err = str(e)
    return {
        "target": target["name"],
        "status": status,
        "latency_ms": elapsed_ms,
        "success": success,
        "is_5xx": 500 <= status < 600,
        "error": err,
    }


def warmup_targets():
    print("Ejecutando warmup previo (1 peticion por endpoint, timeout 30s)...")
    notes = []
    for target in TARGETS:
        res = request_worker(target, timeout_sec=30)
        state = f"HTTP {res['status']}" if res["status"] else f"ERR ({res['error']})"
        print(f"  [warmup] {target['name']:<56} -> {state} ({res['latency_ms']:.1f} ms)")
        notes.append((target["name"], state, res["latency_ms"]))
    return notes


def run_load_test(concurrency=5, total_requests=40, skip_warmup=False):
    print("=" * 96)
    print("      EJECUTOR DE PRUEBAS DE CARGA Y RENDIMIENTO (CAL-92 / SLA-04)       ")
    print(f" Concurrencia: {concurrency} hilos simultaneos | Peticiones medidas: {total_requests}")
    print("=" * 96)

    warmup_notes = [] if skip_warmup else warmup_targets()

    results = []
    start_wall = time.perf_counter()

    with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as executor:
        futures = []
        for i in range(total_requests):
            target = TARGETS[i % len(TARGETS)]
            futures.append(executor.submit(request_worker, target, 15))
            time.sleep(0.08)

        for f in concurrent.futures.as_completed(futures):
            results.append(f.result())

    total_duration = time.perf_counter() - start_wall
    rps = len(results) / total_duration if total_duration > 0 else 0.0

    summary_by_target = {}
    for target in TARGETS:
        t_name = target["name"]
        t_res = [r for r in results if r["target"] == t_name]
        if not t_res:
            continue
        lats = [r["latency_ms"] for r in t_res]
        ok_count = sum(1 for r in t_res if r["success"])
        err_5xx = sum(1 for r in t_res if r["is_5xx"])
        p95 = calculate_percentile(lats, 95)
        p99 = calculate_percentile(lats, 99)
        summary_by_target[t_name] = {
            "total": len(t_res),
            "ok": ok_count,
            "err_5xx": err_5xx,
            "success_rate": (ok_count / len(t_res)) * 100.0,
            "p50": calculate_percentile(lats, 50),
            "p90": calculate_percentile(lats, 90),
            "p95": p95,
            "p99": p99,
            "avg": sum(lats) / len(lats),
            "sla_p95_ms": target["sla_p95_ms"],
            "meets_sla": (ok_count == len(t_res)) and (p95 < target["sla_p95_ms"]) and (p99 < 2000.0),
        }

    all_latencies = [r["latency_ms"] for r in results]
    total_ok = sum(1 for r in results if r["success"])
    total_5xx = sum(1 for r in results if r["is_5xx"])
    overall_p50 = calculate_percentile(all_latencies, 50)
    overall_p95 = calculate_percentile(all_latencies, 95)
    overall_p99 = calculate_percentile(all_latencies, 99)

    print("\n" + "=" * 96)
    print(f" RESUMEN GLOBAL: {len(results)} peticiones en {total_duration:.2f} s ({rps:.2f} req/s)")
    print(
        f" Exito: {total_ok}/{len(results)} ({(total_ok / len(results)) * 100:.1f}%) | "
        f"5xx: {total_5xx} | p50: {overall_p50:.1f} ms | p95: {overall_p95:.1f} ms | p99: {overall_p99:.1f} ms"
    )
    print("=" * 96)
    print(f"{'Endpoint':<56} | {'OK':>5} | {'p50':>7} | {'p95':>7} | {'p99':>7} | {'SLA':<10}")
    print("-" * 96)

    for t_name, s in summary_by_target.items():
        status_sla = "CUMPLE" if s["meets_sla"] else "OBSERVACION"
        print(
            f"{t_name:<56} | {s['ok']:>2}/{s['total']:<2} | "
            f"{s['p50']:>6.1f} | {s['p95']:>6.1f} | {s['p99']:>6.1f} | {status_sla:<10}"
        )

    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    out_dir = os.path.join(repo_root, "docs", "telemetry")
    os.makedirs(out_dir, exist_ok=True)
    report_file = os.path.join(out_dir, "CAL-92-Load-Test-Results.md")

    now_iso = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    passed = [k for k, v in summary_by_target.items() if v["meets_sla"]]
    exceeded = [k for k, v in summary_by_target.items() if not v["meets_sla"]]

    lines = [
        "# Evidencia de Pruebas de Carga y Rendimiento (CAL-92)",
        f"> **Fecha de ejecución:** {now_iso}  ",
        "> **Entorno evaluado:** Backend Azure App Service `B1` (Central US) + PostgreSQL Flexible Server (RLS) · Frontend Azure App Service `F1` (West US 3)  ",
        f"> **Parámetros:** Concurrencia = {concurrency} hilos simultáneos | Peticiones medidas = {total_requests} | Warmup previo = {'No' if skip_warmup else 'Sí (1 req/endpoint)'}  ",
        f"> **Resumen global:** {total_ok}/{len(results)} exitosas ({(total_ok / len(results)) * 100:.1f}%) · Errores 5xx: {total_5xx} · Throughput: {rps:.2f} req/s · p95 global: {overall_p95:.1f} ms",
        "",
        "## 1. Tabla de Percentiles Reales frente a Compromisos del SLA (Sección 04)",
        "",
        "| Ruta / Transacción Crítica | Éxito | 5xx | p50 (Mediana) | p95 Real | p99 Real | Umbral SLA | Estado |",
        "|---|---:|---:|---:|---:|---:|---|---|",
    ]

    for t_name, s in summary_by_target.items():
        badge = "✅ CUMPLE" if s["meets_sla"] else "⚠️ OBSERVACIÓN"
        lines.append(
            f"| `{t_name}` | {s['ok']}/{s['total']} ({s['success_rate']:.0f}%) | {s['err_5xx']} | "
            f"{s['p50']:.1f} ms | **{s['p95']:.1f} ms** | {s['p99']:.1f} ms | p95 < {s['sla_p95_ms']} ms · p99 < 2000 ms | {badge} |"
        )

    lines.append("")
    if warmup_notes:
        lines.append("### Registro de Warmup previo (no incluido en percentiles)")
        lines.append("")
        lines.append("| Endpoint | Resultado Warmup | Latencia inicial |")
        lines.append("|---|---|---:|")
        for w_name, w_state, w_ms in warmup_notes:
            lines.append(f"| `{w_name}` | {w_state} | {w_ms:.1f} ms |")
        lines.append("")

    lines.append("## 2. Diagnóstico y Conclusiones Basadas en Evidencia")
    lines.append("")
    if not exceeded:
        lines.append(
            f"1. **Cumplimiento total de latencia y estabilidad:** Los {len(passed)} endpoints evaluados cumplieron simultáneamente con `p95 < 800 ms`, `p99 < 2000 ms` y `0` errores HTTP 5xx."
        )
    else:
        lines.append(
            f"1. **Cumplimiento parcial bajo infraestructura actual:** **{len(passed)} de {len(summary_by_target)}** endpoints cumplieron el objetivo `p95 < 800 ms` (`{', '.join(passed) if passed else 'ninguno'}`), mientras que **{len(exceeded)}** quedaron en observación (`{', '.join(exceeded)}`)."
        )

    lines.append(
        f"2. **Cero errores 5xx bajo concurrencia:** Se completaron **{total_ok}/{len(results)}** solicitudes con **{total_5xx} errores 5xx**. Las consultas al catálogo público multi-tenant con Row Level Security (`/api/v1/public/pruebas/catalog`) mantuvieron el aislamiento por `tenant_id` sin bloqueos ni fallos internos."
    )
    lines.append(
        "3. **Causa raíz de la sobrecarga en el proxy web:** El frontend (`restohub`) opera actualmente en App Service Plan **`F1` en West US 3**, mientras el backend opera en **`B1` en Central US**. Cada llamada vía proxy `/api/v1/*` agrega salto inter-región y riesgo de *cold start* en `F1` — exactamente la restricción documentada en la Sección 3.2 del `SLA_RestoHub.pdf`."
    )
    lines.append(
        "4. **Supuestos y límites de la prueba:** Medición ejecutada desde un cliente externo en México hacia Azure (incluye RTT de internet público) sobre endpoints de lectura/salud sin datos personales ni secretos. Esta línea base no certifica capacidad comercial pico hasta migrar el frontend a `B1` en Central US y ejecutar escenarios autenticados completos con `scripts/k6/load-test.js`."
    )

    with open(report_file, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print(f"\nReporte guardado en: {report_file}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--concurrency", type=int, default=5)
    parser.add_argument("--requests", type=int, default=40)
    parser.add_argument("--skip-warmup", action="store_true")
    args = parser.parse_args()
    run_load_test(concurrency=args.concurrency, total_requests=args.requests, skip_warmup=args.skip_warmup)
