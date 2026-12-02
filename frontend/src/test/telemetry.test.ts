import { describe, expect, it } from "vitest";

import {
  buildInsights,
  conversionStatus,
  formatMs,
  latencyStatus,
  logSeverityLabel,
  successRateStatus,
  summarizeLogMessage,
} from "@/lib/telemetry";
import type { TelemetryReport } from "@/lib/types";

function report(overrides: {
  summary?: Partial<TelemetryReport["summary"]>;
  totals?: Record<string, number>;
  endpoints?: TelemetryReport["traces"]["endpoints"];
  issues?: TelemetryReport["issues"];
}): TelemetryReport {
  return {
    period: "24h",
    environment: "production",
    generatedAt: "2026-11-27T20:00:00Z",
    sentryUrl: "https://restohub.sentry.io",
    slo: { criticalLatencyP95Ms: 800, successRatePercent: 99.5 },
    summary: {
      apiSuccessRate: 100,
      apiRequests: 200,
      apiServerErrors: 0,
      apiClientRejections: 0,
      worstCriticalP95Ms: 300,
      worstCriticalRoute: "POST /api/v1/orders",
      checkoutConversion: 90,
      unresolvedIssues: 0,
      unresolvedIssuesCapped: false,
      ...overrides.summary,
    },
    metrics: { totals: overrides.totals ?? { orders_opened: 10, checkouts_completed: 9 }, series: [] },
    traces: { endpoints: overrides.endpoints ?? [], series: [] },
    logs: { series: [], topMessages: [] },
    issues: overrides.issues ?? [],
  };
}

describe("hallazgos de telemetria", () => {
  it("sin problemas emite un solo hallazgo de que se cumple el SLA", () => {
    const insights = buildInsights(report({}));

    expect(insights).toHaveLength(1);
    expect(insights[0].status).toBe("good");
  });

  it("sin trafico no inventa hallazgos", () => {
    const insights = buildInsights(
      report({ summary: { apiRequests: 0, apiSuccessRate: null, checkoutConversion: null }, totals: {} }),
    );

    expect(insights).toEqual([]);
  });

  it("prioriza lo critico: 5xx, rutas lentas e issues fatales antes que advertencias", () => {
    const insights = buildInsights(
      report({
        summary: { apiSuccessRate: 98, apiServerErrors: 4, apiClientRejections: 40, checkoutConversion: 60 },
        totals: { orders_opened: 10, checkouts_completed: 6, offline_orders_queued: 3, offline_orders_sent: 1 },
        endpoints: [
          { component: "API", name: "POST /api/v1/orders/{id}/checkout", count: 10, p95Ms: 1200, critical: true },
          { component: "Web", name: "/login", count: 50, p95Ms: 2000, critical: false },
        ],
        issues: [
          { shortId: "RESTOHUB-MESEROS-1", title: "Error", component: "App meseros", level: "fatal", count: 2, lastSeen: null, url: null },
        ],
      }),
    );

    const statuses = insights.map((insight) => insight.status);
    expect(statuses.slice(0, 3)).toEqual(["critical", "critical", "critical"]);
    expect(statuses.slice(3)).toEqual(["warning", "warning", "warning"]);
    expect(insights[1].finding).toContain("POST /api/v1/orders/{id}/checkout");
    // La ruta lenta de la web no es critica del SLA: no genera hallazgo propio.
    expect(insights.some((insight) => insight.finding.includes("/login"))).toBe(false);
    expect(insights.some((insight) => insight.finding.includes("2 pedidos"))).toBe(true);
  });

  it("clasifica los indicadores contra el SLA", () => {
    expect(successRateStatus(report({ summary: { apiSuccessRate: 99.4 } }))).toBe("critical");
    expect(successRateStatus(report({ summary: { apiSuccessRate: null } }))).toBe("idle");
    expect(latencyStatus(report({ summary: { worstCriticalP95Ms: 700 } }))).toBe("warning");
    expect(latencyStatus(report({ summary: { worstCriticalP95Ms: 801 } }))).toBe("critical");
    expect(conversionStatus(report({ summary: { checkoutConversion: 40 } }))).toBe("critical");
  });

  it("muestra milisegundos o segundos segun la magnitud", () => {
    expect(formatMs(187.9)).toBe("188 ms");
    expect(formatMs(1500)).toBe("1.5 s");
  });
});

describe("resumen de mensajes de log", () => {
  it("extrae el motivo de un error serializado y reduce la URL a su ruta", () => {
    const raw = 'Failed to proxy https://app-callejon9-api-prod-70af93.azurewebsites.net/api/v1/auth/me '
      + '{"message":"socket hang up","name":"Error","stack":"Error: socket hang up\\n at TLSSocket.socketCloseListener (node:_http_client:747:27)';
    const { summary, detail } = summarizeLogMessage(raw);
    expect(summary).toBe("Failed to proxy /api/v1/auth/me: socket hang up");
    expect(detail).toBe(raw);
  });

  it("aguanta JSON recortado sin prefijo", () => {
    const { summary } = summarizeLogMessage('{"message":"socket hang up","name":"Error","stack":"Error: socket hang up\\n at TLSSo…');
    expect(summary).toBe("socket hang up");
  });

  it("deja igual un mensaje que ya es legible", () => {
    expect(summarizeLogMessage("Pedido sin conexion en cola")).toEqual({
      summary: "Pedido sin conexion en cola",
      detail: null,
    });
  });

  it("acorta los UUID del resumen y conserva el texto completo en el detalle", () => {
    const raw = "Reutilizacion de refresh token detectada: familia 02d6d310-2df6-4637-bcb0-a5c7658d854d";
    const { summary, detail } = summarizeLogMessage(raw);
    expect(summary).toBe("Reutilizacion de refresh token detectada: familia 02d6d310…");
    expect(detail).toBe(raw);
  });

  it("nombra la severidad en espanol", () => {
    expect(logSeverityLabel("warn")).toBe("Advertencia");
    expect(logSeverityLabel("error")).toBe("Error");
  });
});
