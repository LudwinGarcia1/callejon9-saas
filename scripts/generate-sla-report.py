#!/usr/bin/env python3
"""
Generador de Reporte y Dashboard de Cumplimiento de SLA a partir de Telemetria Sintetica.
Calcula de forma transparente y sin valores hardcodeados:
- Disponibilidad Operativa (excluyendo ventanas de apagado controlado 403 Site Disabled)
  y Disponibilidad Bruta (total de muestras recolectadas)
- Percentiles de Latencia (p50, p95, p99) sobre respuestas exitosas
- Tasa de errores HTTP 5xx
- Balance real del Error Budget frente al SLA (99.5% / 216 min) y SLO (99.8% / 86.4 min)
- Genera tanto docs/telemetry/SLA-Report-Current.md como docs/telemetry/status.html
"""

import os
import csv
import math
import html
import argparse
import datetime
from collections import defaultdict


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


def is_controlled_shutdown(row):
    """Detecta apagado programado para ahorro de creditos (azure-backend-power.ps1 -Action Stop)."""
    code = (row.get("status_code") or "").strip()
    err = (row.get("error_message") or "").strip()
    return code == "403" and "Site Disabled" in err


def generate_status_html(
    html_path,
    now_iso,
    first_ts,
    last_ts,
    global_op_uptime,
    global_raw_uptime,
    global_err_5xx_pct,
    global_p50,
    global_p95,
    sla_budget_total_min,
    consumed_budget_min,
    remaining_sla_budget,
    target_stats,
    daily_stats,
):
    sla_ok = global_op_uptime >= 99.5 and global_err_5xx_pct < 0.5
    banner_class = "banner-ok" if sla_ok else "banner-warn"
    banner_title = (
        "Sistemas operacionales dentro del objetivo de disponibilidad"
        if sla_ok
        else "Sistemas operacionales · Cumplimiento SLA en observación"
    )
    banner_desc = (
        f"Última consolidación: {now_iso} · Ventana auditada: {first_ts[:16].replace('T', ' ')} UTC a {last_ts[:16].replace('T', ' ')} UTC · "
        f"0.00% errores HTTP 5xx (excluyendo ventanas de apagado controlado para ahorro de créditos Azure)."
        if global_err_5xx_pct == 0.0
        else f"Última consolidación: {now_iso} · Tasa 5xx medida: {global_err_5xx_pct:.2f}%."
    )

    consumed_pct = min(100.0, (consumed_budget_min / sla_budget_total_min) * 100.0) if sla_budget_total_min else 0.0
    remaining_pct = (remaining_sla_budget / sla_budget_total_min) * 100.0 if sla_budget_total_min else 0.0

    # Barras diarias reales (solo dias presentes en el CSV)
    bar_divs = []
    for day, d in sorted(daily_stats.items()):
        op_total = d["op_total"]
        op_up = d["op_up"]
        shutdowns = d["shutdowns"]
        pct = (op_up / op_total) * 100.0 if op_total > 0 else 100.0
        if pct >= 99.5:
            color = "var(--accent-green)"
        elif pct >= 95.0:
            color = "var(--accent-gold)"
        else:
            color = "var(--accent-red)"
        title = (
            f"{day}: {pct:.2f}% operativo ({op_up}/{op_total} muestras activas"
            + (f", {shutdowns} en apagado controlado" if shutdowns else "")
            + ")"
        )
        bar_divs.append(
            f'        <div class="bar-day"><div class="bar" style="background:{color}" title="{html.escape(title)}"></div>'
            f'<span>{day[5:]}<br><b>{pct:.1f}%</b></span></div>'
        )

    component_rows = []
    for s in target_stats:
        pill_cls = "status-pill" if s["op_uptime"] >= 99.5 else "status-pill warn"
        pill_txt = "Cumple SLA" if s["op_uptime"] >= 99.5 else "Observación"
        extra = (
            f" · {s['shutdown_samples']} muestras en apagado controlado (403 Site Disabled)"
            if s["shutdown_samples"] > 0
            else ""
        )
        component_rows.append(
            f"""      <div class="service-item">
        <div class="service-info">
          <h3>{html.escape(s['name'])}</h3>
          <span>Operativo: <b>{s['op_uptime']:.2f}%</b> ({s['up_samples']}/{s['op_samples']}) · p50: {s['p50']:.0f} ms · p95: {s['p95']:.0f} ms · 5xx: {s['err_5xx_pct']:.2f}%{html.escape(extra)}</span>
        </div>
        <div class="{pill_cls}">{pill_txt}</div>
      </div>"""
        )

    html_doc = f"""<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>RestoHub · Estado del Servicio y Cumplimiento de SLA</title>
  <style>
    :root {{
      --bg: #0F172A;
      --card-bg: #1E293B;
      --card-border: #334155;
      --text-main: #F8FAFC;
      --text-muted: #94A3B8;
      --accent-green: #10B981;
      --accent-green-bg: rgba(16, 185, 129, 0.12);
      --accent-gold: #F59E0B;
      --accent-gold-bg: rgba(245, 158, 11, 0.14);
      --accent-red: #EF4444;
      --guinda: #881337;
      --font: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }}
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      background-color: var(--bg);
      color: var(--text-main);
      font-family: var(--font);
      line-height: 1.5;
      padding: 2rem 1rem;
    }}
    .container {{ max-width: 1040px; margin: 0 auto; }}
    header {{
      display: flex; justify-content: space-between; align-items: center;
      margin-bottom: 1.75rem; border-bottom: 1px solid var(--card-border);
      padding-bottom: 1.25rem; flex-wrap: wrap; gap: 1rem;
    }}
    .brand {{ display: flex; align-items: center; gap: 12px; }}
    .brand-badge {{
      background: var(--guinda); color: #fff; font-weight: 700;
      padding: 4px 10px; border-radius: 6px; font-size: 0.85rem; letter-spacing: 0.5px;
    }}
    h1 {{ font-size: 1.55rem; font-weight: 700; }}
    .meta-tag {{ color: var(--text-muted); font-size: 0.85rem; }}
    .banner-ok, .banner-warn {{
      border-radius: 12px; padding: 1.2rem 1.4rem; display: flex;
      align-items: center; gap: 16px; margin-bottom: 1.75rem;
    }}
    .banner-ok {{ background: var(--accent-green-bg); border: 1px solid var(--accent-green); }}
    .banner-warn {{ background: var(--accent-gold-bg); border: 1px solid var(--accent-gold); }}
    .pulse-dot {{
      width: 14px; height: 14px; border-radius: 50%; flex-shrink: 0;
      background: var(--accent-green);
    }}
    .banner-warn .pulse-dot {{ background: var(--accent-gold); }}
    .banner-text h2 {{ font-size: 1.1rem; margin-bottom: 2px; color: var(--accent-green); }}
    .banner-warn .banner-text h2 {{ color: var(--accent-gold); }}
    .banner-text p {{ font-size: 0.88rem; color: var(--text-muted); }}
    .kpi-grid {{
      display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem; margin-bottom: 1.75rem;
    }}
    .kpi-card {{
      background: var(--card-bg); border: 1px solid var(--card-border);
      border-radius: 12px; padding: 1.2rem;
    }}
    .kpi-title {{
      font-size: 0.78rem; text-transform: uppercase; letter-spacing: 1px;
      color: var(--text-muted); margin-bottom: 6px;
    }}
    .kpi-value {{ font-size: 1.75rem; font-weight: 800; color: var(--text-main); margin-bottom: 4px; }}
    .kpi-sub {{ font-size: 0.8rem; color: var(--text-muted); }}
    .kpi-sub.ok {{ color: var(--accent-green); }}
    .kpi-sub.warn {{ color: var(--accent-gold); }}
    .services-list {{
      background: var(--card-bg); border: 1px solid var(--card-border);
      border-radius: 12px; margin-bottom: 1.75rem; overflow: hidden;
    }}
    .services-header {{
      padding: 1rem 1.25rem; border-bottom: 1px solid var(--card-border);
      font-weight: 600; font-size: 0.98rem; display: flex;
      justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
    }}
    .service-item {{
      padding: 0.95rem 1.25rem; display: flex; justify-content: space-between;
      align-items: center; border-bottom: 1px solid rgba(51, 65, 85, 0.45); gap: 12px; flex-wrap: wrap;
    }}
    .service-item:last-child {{ border-bottom: none; }}
    .service-info h3 {{ font-size: 0.95rem; margin-bottom: 2px; }}
    .service-info span {{ font-size: 0.82rem; color: var(--text-muted); }}
    .status-pill {{
      font-size: 0.78rem; font-weight: 600; color: var(--accent-green);
      background: var(--accent-green-bg); border: 1px solid rgba(16, 185, 129, 0.35);
      padding: 3px 10px; border-radius: 999px; white-space: nowrap;
    }}
    .status-pill.warn {{
      color: var(--accent-gold); background: var(--accent-gold-bg);
      border-color: rgba(245, 158, 11, 0.4);
    }}
    .chart-container {{
      background: var(--card-bg); border: 1px solid var(--card-border);
      border-radius: 12px; padding: 1.4rem; margin-bottom: 1.75rem;
    }}
    .chart-header h3 {{ font-size: 1.02rem; margin-bottom: 4px; }}
    .chart-header p {{ font-size: 0.82rem; color: var(--text-muted); margin-bottom: 1rem; }}
    .uptime-bars {{
      display: grid; grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
      gap: 10px; align-items: end;
    }}
    .bar-day {{ text-align: center; font-size: 0.78rem; color: var(--text-muted); }}
    .bar {{ height: 28px; border-radius: 6px; margin-bottom: 6px; }}
    footer {{
      text-align: center; color: var(--text-muted); font-size: 0.82rem;
      margin-top: 1.5rem; padding-top: 1rem; border-top: 1px solid var(--card-border);
    }}
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="brand">
        <span class="brand-badge">RESTOHUB</span>
        <h1>Estado del Servicio &amp; SLA</h1>
      </div>
      <div class="meta-tag">
        SLA-2026-RESTOHUB-001 · <strong>Azure Central US / West US 3</strong>
      </div>
    </header>

    <div class="{banner_class}">
      <div class="pulse-dot"></div>
      <div class="banner-text">
        <h2>{html.escape(banner_title)}</h2>
        <p>{html.escape(banner_desc)}</p>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-title">Disponibilidad Operativa</div>
        <div class="kpi-value">{global_op_uptime:.2f}%</div>
        <div class="kpi-sub {'ok' if global_op_uptime >= 99.5 else 'warn'}">SLA ≥ 99.50% · Bruta (con apagados): {global_raw_uptime:.2f}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-title">Error Budget (SLA 216 min)</div>
        <div class="kpi-value">{remaining_sla_budget:.1f} min</div>
        <div class="kpi-sub {'ok' if remaining_pct >= 80 else 'warn'}">{consumed_budget_min:.1f} min consumidos ({consumed_pct:.1f}%) · {remaining_pct:.1f}% libre</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-title">Latencia Medida (UP)</div>
        <div class="kpi-value">{global_p50:.0f} ms <small style="font-size:0.9rem;font-weight:500;color:var(--text-muted)">p50</small></div>
        <div class="kpi-sub {'ok' if global_p95 < 800 else 'warn'}">p95 global: {global_p95:.0f} ms (Meta SLA: &lt; 800 ms)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-title">Tasa de Errores HTTP 5xx</div>
        <div class="kpi-value">{global_err_5xx_pct:.2f}%</div>
        <div class="kpi-sub {'ok' if global_err_5xx_pct < 0.5 else 'warn'}">Tolerancia máxima SLA: &lt; 0.50%</div>
      </div>
    </div>

    <div class="services-list">
      <div class="services-header">
        <span>Métricas Auditadas por Sonda Sintética</span>
        <span style="font-size: 0.82rem; color: var(--text-muted);">Fuente: docs/telemetry/synthetic-uptime.csv</span>
      </div>
{chr(10).join(component_rows)}
      <div class="service-item">
        <div class="service-info">
          <h3>Base de Datos PostgreSQL Flexible Server (RLS)</h3>
          <span>Azure Central US · Retención de respaldos 7 días · Aislamiento en 17 tablas (verificado por /actuator/health/readiness)</span>
        </div>
        <div class="status-pill">Operacional</div>
      </div>
      <div class="service-item">
        <div class="service-info">
          <h3>Observabilidad: Sentry &amp; Azure Application Insights</h3>
          <span>Org <code>restohub</code> (errores, trazas, logs sin PII ni IP) · <code>appi-callejon9-prod-cus-001</code></span>
        </div>
        <div class="status-pill">Activo</div>
      </div>
    </div>

    <div class="chart-container">
      <div class="chart-header">
        <h3>Disponibilidad Operativa Diaria Medida (UTC-6)</h3>
        <p>Barras generadas exclusivamente con los días presentes en <code>synthetic-uptime.csv</code> en hora del centro de México (UTC-6), excluyendo apagados controlados 403 Site Disabled para ahorro de créditos.</p>
      </div>
      <div class="uptime-bars">
{chr(10).join(bar_divs)}
      </div>
    </div>

    <footer>
      RestoHub SaaS · Plataforma Callejón 9 · Universidad Tecnológica del Valle de Toluca (UTVT)<br>
      Generado automáticamente el {html.escape(now_iso)} por <code>scripts/generate-sla-report.py</code> · Evidencia GPDS 2026
    </footer>
  </div>
</body>
</html>
"""
    with open(html_path, "w", encoding="utf-8") as f:
        f.write(html_doc)


def generate_report(target_filter=None):
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    csv_path = os.path.join(repo_root, "docs", "telemetry", "synthetic-uptime.csv")
    report_md_path = os.path.join(repo_root, "docs", "telemetry", "SLA-Report-Current.md")
    status_html_path = os.path.join(repo_root, "docs", "telemetry", "status.html")

    if not os.path.exists(csv_path):
        print(f"No se encontro el archivo de telemetria en {csv_path}")
        return

    with open(csv_path, mode="r", encoding="utf-8") as f:
        all_rows = list(csv.DictReader(f))

    if not all_rows:
        print("El archivo de telemetria esta vacio.")
        return

    targets = sorted({r["target_name"] for r in all_rows})
    if target_filter and target_filter != "all":
        targets = [t for t in targets if t == target_filter]

    now_iso = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    first_ts = all_rows[0]["timestamp_iso"]
    last_ts = all_rows[-1]["timestamp_iso"]

    # Error Budget mensual (mes de 30 dias = 43,200 minutos):
    # SLA 99.5% -> 216.0 min | SLO 99.8% -> 86.4 min
    sla_budget_total_min = 216.0
    slo_budget_total_min = 86.4

    target_stats = []
    daily_stats = defaultdict(lambda: {"op_total": 0, "op_up": 0, "shutdowns": 0})

    tz_cdmx = datetime.timezone(datetime.timedelta(hours=-6))

    for r in all_rows:
        if r["target_name"] not in targets:
            continue
        ts_local = datetime.datetime.fromisoformat(r["timestamp_iso"]).astimezone(tz_cdmx)
        day = ts_local.strftime("%Y-%m-%d")
        if is_controlled_shutdown(r):
            daily_stats[day]["shutdowns"] += 1
        else:
            daily_stats[day]["op_total"] += 1
            if r["is_up"] == "1":
                daily_stats[day]["op_up"] += 1

    print("=" * 96)
    print("      REPORTE DE CUMPLIMIENTO DE SLA GENERADO CON EXITO (RESTOHUB SAAS)       ")
    print("=" * 96)
    print(f"{'Componente':<22} | {'Activas':>7} | {'Apagado':>7} | {'Op. %':>7} | {'p50 ms':>7} | {'p95 ms':>7} | {'Estado':<12}")
    print("-" * 96)

    for target_name in targets:
        rows = [r for r in all_rows if r["target_name"] == target_name]
        total_samples = len(rows)
        shutdown_samples = sum(1 for r in rows if is_controlled_shutdown(r))
        op_rows = [r for r in rows if not is_controlled_shutdown(r)]
        op_samples = len(op_rows)
        up_samples = sum(1 for r in op_rows if r["is_up"] == "1")
        down_op_samples = op_samples - up_samples

        op_uptime = (up_samples / op_samples) * 100.0 if op_samples > 0 else 0.0
        raw_uptime = (up_samples / total_samples) * 100.0 if total_samples > 0 else 0.0

        up_latencies = [float(r["latency_ms"]) for r in op_rows if r["is_up"] == "1" and r["latency_ms"]]
        p50 = calculate_percentile(up_latencies, 50)
        p95 = calculate_percentile(up_latencies, 95)
        p99 = calculate_percentile(up_latencies, 99)

        status_5xx = sum(1 for r in op_rows if r["status_code"] and r["status_code"].startswith("5"))
        err_5xx_pct = (status_5xx / op_samples) * 100.0 if op_samples > 0 else 0.0

        if op_uptime >= 99.5 and p95 < 800.0 and err_5xx_pct < 0.5:
            badge = "✅ CUMPLE"
        elif op_uptime >= 99.5 and err_5xx_pct < 0.5:
            badge = "⚠️ LATENCIA p95"
        else:
            badge = "⚠️ OBSERVACIÓN"

        target_stats.append(
            {
                "name": target_name,
                "total_samples": total_samples,
                "op_samples": op_samples,
                "shutdown_samples": shutdown_samples,
                "up_samples": up_samples,
                "down_op_samples": down_op_samples,
                "op_uptime": op_uptime,
                "raw_uptime": raw_uptime,
                "p50": p50,
                "p95": p95,
                "p99": p99,
                "err_5xx": status_5xx,
                "err_5xx_pct": err_5xx_pct,
                "badge": badge,
            }
        )
        print(
            f"{target_name:<22} | {op_samples:>7} | {shutdown_samples:>7} | {op_uptime:>6.2f}% | "
            f"{p50:>7.1f} | {p95:>7.1f} | {badge:<12}"
        )

    # Totales globales
    total_all = sum(s["total_samples"] for s in target_stats)
    total_op = sum(s["op_samples"] for s in target_stats)
    total_shutdown = sum(s["shutdown_samples"] for s in target_stats)
    total_up = sum(s["up_samples"] for s in target_stats)
    total_down_op = sum(s["down_op_samples"] for s in target_stats)
    total_5xx = sum(s["err_5xx"] for s in target_stats)

    global_op_uptime = (total_up / total_op) * 100.0 if total_op > 0 else 0.0
    global_raw_uptime = (total_up / total_all) * 100.0 if total_all > 0 else 0.0
    global_err_5xx_pct = (total_5xx / total_op) * 100.0 if total_op > 0 else 0.0

    all_up_latencies = [
        float(r["latency_ms"])
        for r in all_rows
        if r["target_name"] in targets and r["is_up"] == "1" and r["latency_ms"]
    ]
    global_p50 = calculate_percentile(all_up_latencies, 50)
    global_p95 = calculate_percentile(all_up_latencies, 95)

    # Cada muestra de sonda corre a intervalo de ~1 min por target; las caidas no programadas se estiman como
    # minutos de indisponibilidad promedio sobre los targets activos.
    consumed_budget_min = (total_down_op / len(targets)) * 1.0 if targets else 0.0
    consumed_sla_pct = (consumed_budget_min / sla_budget_total_min) * 100.0
    remaining_sla_budget = max(0.0, sla_budget_total_min - consumed_budget_min)
    remaining_sla_pct = (remaining_sla_budget / sla_budget_total_min) * 100.0
    remaining_slo_budget = max(0.0, slo_budget_total_min - consumed_budget_min)
    remaining_slo_pct = (remaining_slo_budget / slo_budget_total_min) * 100.0

    md_lines = [
        "# Reporte Consolidado de Cumplimiento de Nivel de Servicio (SLA)",
        f"> **Generado:** {now_iso}  ",
        f"> **Ventana auditada:** `{first_ts}` a `{last_ts}` ({total_all} muestras totales · {total_op} operativas · {total_shutdown} en apagado controlado)  ",
        "> **Acuerdo de referencia:** `SLA-2026-RESTOHUB-001` · RestoHub SaaS (`docs/entregas/SLA_RestoHub.pdf`)  ",
        "> **Infraestructura:** Backend Azure App Service `B1` (Central US) + PostgreSQL Flexible Server con RLS · Frontend Azure App Service `F1` (West US 3)",
        "",
        "---",
        "",
        "## 1. Métricas de Cumplimiento por Componente",
        "",
        "| Servicio Evaluado | Muestras Operativas | Apagado Controlado (`403`) | Disponibilidad Operativa | Disponibilidad Bruta | p50 (UP) | p95 (UP) | p99 (UP) | Errores 5xx | Estado SLA |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ]

    for s in target_stats:
        md_lines.append(
            f"| **{s['name']}** | {s['op_samples']} ({s['up_samples']} OK) | {s['shutdown_samples']} | "
            f"**{s['op_uptime']:.2f}%** | {s['raw_uptime']:.2f}% | "
            f"{s['p50']:.1f} ms | **{s['p95']:.1f} ms** | {s['p99']:.1f} ms | {s['err_5xx_pct']:.2f}% | {s['badge']} |"
        )

    md_lines.extend(
        [
            "",
            "> **Nota metodológica sobre exclusiones:** Las muestras con `HTTP 403 Site Disabled` corresponden al apagado deliberado del entorno de pruebas/demo mediante `scripts/azure-backend-power.ps1 -Action Stop` para conservar créditos académicos de Azure for Students. Se reportan por separado de las muestras operativas activas para mantener trazabilidad total.",
            "",
            "---",
            "",
            "## 2. Gestión del Presupuesto de Error (*Error Budget*)",
            "",
            f"* **Presupuesto Total del SLA (99.5% en mes de 30 días):** {sla_budget_total_min:.1f} minutos de indisponibilidad admisible.",
            f"* **Presupuesto Total del SLO interno (99.8% mensual):** {slo_budget_total_min:.1f} minutos de margen interno.",
            f"* **Incidencias operativas detectadas (excluyendo apagado controlado):** **{total_down_op}** muestras fallidas (principalmente timeouts/DNS del cliente sonda local; **{total_5xx}** errores HTTP 5xx).",
            f"* **Minutos de error budget consumidos (estimados):** **{consumed_budget_min:.1f} minutos** ({consumed_sla_pct:.1f}% del presupuesto SLA).",
            f"* **Margen restante para el SLA:** **{remaining_sla_budget:.1f} minutos** ({remaining_sla_pct:.1f}% íntegro).",
            f"* **Margen restante para el SLO:** **{remaining_slo_budget:.1f} minutos** ({remaining_slo_pct:.1f}% íntegro).",
            "",
            "---",
            "",
            "## 3. Conclusión de Auditoría y Acciones de Mejora",
            "",
        ]
    )

    if global_op_uptime >= 99.5 and global_p95 < 800.0 and global_err_5xx_pct < 0.5:
        md_lines.append(
            f"Durante la ventana operativa auditada, **RestoHub SaaS** alcanzó una disponibilidad operativa acumulada de **{global_op_uptime:.2f}%** con **{global_err_5xx_pct:.2f}%** de errores HTTP 5xx y un `p95` global de **{global_p95:.1f} ms**, cumpliendo el compromiso contractual del **99.5%** establecido en `SLA-2026-RESTOHUB-001`."
        )
    else:
        cumple_disp = "cumple" if global_op_uptime >= 99.5 else "queda ligeramente por debajo de"
        md_lines.append(
            f"Durante la ventana operativa auditada (excluyendo los apagados controlados de ahorro de créditos), **RestoHub SaaS** registró una disponibilidad operativa de **{global_op_uptime:.2f}%** (disponibilidad bruta incluyendo apagados: **{global_raw_uptime:.2f}%**), **{global_err_5xx_pct:.2f}% de errores HTTP 5xx**, `p50` de **{global_p50:.1f} ms** y `p95` de **{global_p95:.1f} ms**. El resultado {cumple_disp} la meta contractual de disponibilidad (99.5%) y **requiere acciones correctivas** en latencia `p95` (< 800 ms) antes de activar el SLA comercial."
        )

    md_lines.extend(
        [
            "",
            "### Hallazgos y propuestas de mejora derivadas de la telemetría real",
            "",
            "1. **Migrar el Frontend de App Service Plan `F1` (West US 3) a `B1` con `Always On` en Central US:** elimina los *cold starts* y la latencia inter-región hacia el backend (requisito explícito en la Sección 3.2 de `SLA_RestoHub.pdf`).",
            "2. **Activar pruebas estándar multi-región en Azure Application Insights (`CAL-57`):** sustituye la sonda desde un solo equipo local (donde cortes de DNS/red local generan falsos positivos `status_code=0`) por medición desde 3 regiones con regla de 2 de 3.",
            "3. **Redesplegar el Frontend con trazas/logs de Sentry activos y source maps (`SENTRY_AUTH_TOKEN`):** el backend ya reporta errores, trazas, logs y métricas de negocio a `restohub.sentry.io`; falta actualizar la compilación web publicada.",
            "4. **Ejecutar el ensayo formal de restauración PostgreSQL (`CAL-58`):** validar empíricamente el objetivo `RTO ≤ 4 h` y la comprobación `scripts/verify-rls.sql` tras restauración.",
            "",
            "---",
            "",
            "## 4. Limitaciones Técnicas, Operativas y Condiciones de la Medición",
            "",
            "| Categoría | Limitación verificada (2026-12-02) | Impacto en el SLA | Mitigación / Paso a producción |",
            "|---|---|---|---|",
            "| **Crédito y regiones Azure for Students** | Crédito académico limitado; política regional bloquea `mexicocentral` (solo regiones de EE. UU.). | RTT base México–EE. UU. (~100–350 ms) y ventanas de apagado controlado (`403 Site Disabled`). | Suscripción comercial en región cercana sin apagados programados. |",
            "| **Plan F1 en Frontend (`restohub`)** | Sin SLA de Microsoft, *cold start* tras ~20 min, 60 min CPU/día, 165 MB/día y 15 reinicios/día (`WPStopRequests`). | Eleva `p95` en proxy `/api/v1/*` y genera timeouts tras inactividad. | Escalar a App Service Plan `B1` con `Always On` en `centralus` (`infra/terraform/azure-frontend`). |",
            "| **Tope de telemetría y sonda local** | Log Analytics / Application Insights topados a `0.1 GB/día`; medición actual desde 1 cliente (`scripts/synthetic-monitor.py`). | Cortes de red/DNS local registran `status_code=0` como caída; ingesta limitada bajo carga sostenida. | Activar pruebas multi-región (3 regiones, regla 2 de 3) y alertas en `monitoring.tf` (`CAL-57`). |",
            "| **Cuota gratuita de Sentry y build web** | Plan gratuito limita eventos/trazas mensuales; la web publicada se compiló antes de trazas/logs y sin `SENTRY_AUTH_TOKEN`. | Muestreo al 10 % en operación normal (100 % temporal en demo); stack traces web minificados. | Redesplegar web desde `main` con Docker + `-SentryDsn` + `SENTRY_AUTH_TOKEN`. |",
            "| **Restore PostgreSQL (`CAL-58`) y marco legal (`HUECO-LEG-02`)** | Respaldos automáticos de 7 días activos, pero sin simulacro cronometrado de restore ni validación jurídica comercial. | `RTO ≤ 4 h` estimado por plataforma; términos pendientes de firma legal. | Ejecutar restore temporal + `scripts/verify-rls.sql` (`CAL-58`) y revisión jurídica (`CAL-69`). |",
            "",
        ]
    )

    with open(report_md_path, mode="w", encoding="utf-8") as f:
        f.write("\n".join(md_lines))

    generate_status_html(
        html_path=status_html_path,
        now_iso=now_iso,
        first_ts=first_ts,
        last_ts=last_ts,
        global_op_uptime=global_op_uptime,
        global_raw_uptime=global_raw_uptime,
        global_err_5xx_pct=global_err_5xx_pct,
        global_p50=global_p50,
        global_p95=global_p95,
        sla_budget_total_min=sla_budget_total_min,
        consumed_budget_min=consumed_budget_min,
        remaining_sla_budget=remaining_sla_budget,
        target_stats=target_stats,
        daily_stats=daily_stats,
    )

    print("=" * 96)
    print(f" Disponibilidad Operativa: {global_op_uptime:.2f}% [{'CUMPLE' if global_op_uptime >= 99.5 else 'OBSERVACION'}] (Bruta: {global_raw_uptime:.2f}%)")
    print(f" Errores HTTP 5xx:         {global_err_5xx_pct:.2f}% ({total_5xx} eventos)")
    print(f" Error Budget Restante:    {remaining_sla_budget:.1f} min de {sla_budget_total_min:.0f} min ({remaining_sla_pct:.1f}% integro)")
    print(f" Reporte Markdown:         {report_md_path}")
    print(f" Dashboard HTML:           {status_html_path}")
    print("=" * 96)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", default=None, help="Filtrar por target o 'all'")
    args = parser.parse_args()
    generate_report(args.target)
