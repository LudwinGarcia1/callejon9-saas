#!/usr/bin/env python3
"""
Sonda de Monitoreo Sintetico Continuo - RestoHub / Callejon 9 SaaS
Respalda el SLA-2026-RESTOHUB-001 (Monitoreo externo periodico).

Mide:
- Disponibilidad (Uptime %)
- Latencia de respuesta en milisegundos (p50, p95, p99)
- Codigos de estado HTTP (200 OK vs errores 5xx / 4xx)
- Consumo del presupuesto de error (Error Budget)
"""

import sys
import os
import time
import argparse
import urllib.request
import urllib.error
import datetime
import csv
import json

TARGETS = [
    {
        "name": "Frontend-Produccion",
        "url": "https://restohub.azurewebsites.net",
        "expected_code": 200,
        "critical": True
    },
    {
        "name": "Backend-API-Health",
        "url": "https://app-callejon9-api-prod-70af93.azurewebsites.net/actuator/health",
        "expected_code": 200,
        "critical": True
    }
]

DEFAULT_INTERVAL_SECONDS = 60

def get_output_paths():
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    telemetry_dir = os.path.join(repo_root, "docs", "telemetry")
    os.makedirs(telemetry_dir, exist_ok=True)
    csv_path = os.path.join(telemetry_dir, "synthetic-uptime.csv")
    jsonl_path = os.path.join(telemetry_dir, "synthetic-uptime.jsonl")
    return csv_path, jsonl_path

def init_csv(csv_path):
    if not os.path.exists(csv_path) or os.path.getsize(csv_path) == 0:
        with open(csv_path, mode="w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow([
                "timestamp_iso",
                "target_name",
                "url",
                "status_code",
                "latency_ms",
                "is_up",
                "error_message"
            ])

def probe_target(target):
    name = target["name"]
    url = target["url"]
    headers = {
        "User-Agent": "RestoHub-SLA-SyntheticProbe/1.0"
    }
    req = urllib.request.Request(url, headers=headers)
    
    start_time = time.perf_counter()
    timestamp_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    status_code = None
    is_up = 0
    error_message = ""

    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            elapsed_ms = (time.perf_counter() - start_time) * 1000.0
            status_code = resp.getcode()
            if status_code == target["expected_code"]:
                is_up = 1
            else:
                error_message = f"Inesperado HTTP {status_code}"
    except urllib.error.HTTPError as e:
        elapsed_ms = (time.perf_counter() - start_time) * 1000.0
        status_code = e.code
        error_message = f"HTTPError: {e.code} {e.reason}"
    except urllib.error.URLError as e:
        elapsed_ms = (time.perf_counter() - start_time) * 1000.0
        status_code = 0
        error_message = f"URLError: {e.reason}"
    except Exception as e:
        elapsed_ms = (time.perf_counter() - start_time) * 1000.0
        status_code = 0
        error_message = f"Exception: {str(e)}"

    return {
        "timestamp_iso": timestamp_iso,
        "target_name": name,
        "url": url,
        "status_code": status_code,
        "latency_ms": round(elapsed_ms, 2),
        "is_up": is_up,
        "error_message": error_message
    }

def record_sample(csv_path, jsonl_path, sample):
    with open(csv_path, mode="a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow([
            sample["timestamp_iso"],
            sample["target_name"],
            sample["url"],
            sample["status_code"],
            sample["latency_ms"],
            sample["is_up"],
            sample["error_message"]
        ])
    with open(jsonl_path, mode="a", encoding="utf-8") as f:
        f.write(json.dumps(sample) + "\n")

def main():
    parser = argparse.ArgumentParser(description="Sonda Sintetica de Disponibilidad y Latencia SLA")
    parser.add_argument("--once", action="store_true", help="Ejecutar una sola iteracion y salir")
    parser.add_argument("--interval", type=int, default=DEFAULT_INTERVAL_SECONDS, help="Intervalo en segundos entre chequeos")
    args = parser.parse_args()

    csv_path, jsonl_path = get_output_paths()
    init_csv(csv_path)

    print("=" * 80)
    print("      SONDA DE MONITOREO SINTETICO CONTINUO - RESTOHUB / CALLEJON 9 SAAS       ")
    print(f"  Frecuencia: Cada {args.interval} segundos | SLA: SLA-2026-RESTOHUB-001       ")
    print(f"  Salida CSV: {csv_path}")
    print("=" * 80)

    try:
        while True:
            for target in TARGETS:
                sample = probe_target(target)
                record_sample(csv_path, jsonl_path, sample)
                
                status_label = "UP [OK]" if sample["is_up"] == 1 else f"DOWN [{sample['status_code']} {sample['error_message']}]"
                now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                print(f"[{now_str}] {sample['target_name']:<22} -> {status_label:<15} | Latencia: {sample['latency_ms']:>7.2f} ms", flush=True)

            if args.once:
                print("Chequeo unico finalizado.", flush=True)
                break

            time.sleep(args.interval)
    except KeyboardInterrupt:
        print("\nSonda detenida por el usuario.", flush=True)

if __name__ == "__main__":
    main()
