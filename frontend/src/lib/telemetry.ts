import type { TelemetryPeriod, TelemetryReport } from "./types";

export type TelemetryStatus = "good" | "warning" | "critical" | "idle";

export interface TelemetryInsight {
  status: Exclude<TelemetryStatus, "idle">;
  /** Que pasa, con la cifra. */
  finding: string;
  /** Que hacer al respecto. */
  action: string;
}

/** Nombres legibles de las metricas de negocio que envian la API, la web y las apps. */
export const METRIC_LABELS: Record<string, string> = {
  orders_opened: "Comandas abiertas",
  orders_sent_to_kitchen: "Enviadas a cocina",
  checkouts_completed: "Cobradas",
  login_failures: "Inicios de sesión fallidos",
  session_refresh_failures: "Sesiones vencidas en la web",
  offline_orders_queued: "Pedidos sin conexión en cola",
  offline_orders_sent: "Pedidos sin conexión enviados",
  orders_rejected: "Pedidos rechazados",
};

const numberFormat = new Intl.NumberFormat("es-MX");
const percentFormat = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });

export function formatCount(value: number): string {
  return numberFormat.format(Math.round(value));
}

export function formatPercent(value: number): string {
  return `${percentFormat.format(value)} %`;
}

export function formatMs(value: number): string {
  return value >= 1000 ? `${percentFormat.format(value / 1000)} s` : `${Math.round(value)} ms`;
}

/** Etiqueta del eje de tiempo: hora en 24 h, dia y mes en 7 y 30 dias. */
export function telemetryTimeFormatter(period: TelemetryPeriod): (timestamp: number) => string {
  const format =
    period === "24h"
      ? new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit" })
      : new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });
  return (timestamp) => format.format(new Date(timestamp * 1000));
}

export function successRateStatus(report: TelemetryReport): TelemetryStatus {
  const rate = report.summary.apiSuccessRate;
  if (rate === null) return "idle";
  return rate >= report.slo.successRatePercent ? "good" : "critical";
}

export function latencyStatus(report: TelemetryReport): TelemetryStatus {
  const p95 = report.summary.worstCriticalP95Ms;
  if (p95 === null) return "idle";
  const target = report.slo.criticalLatencyP95Ms;
  if (p95 > target) return "critical";
  return p95 > target * 0.75 ? "warning" : "good";
}

/** Comandas cobradas sobre abiertas: por debajo de 70 % hay comandas que se quedan sin cobrar. */
export function conversionStatus(report: TelemetryReport): TelemetryStatus {
  const conversion = report.summary.checkoutConversion;
  if (conversion === null) return "idle";
  if (conversion < 50) return "critical";
  return conversion < 70 ? "warning" : "good";
}

export function issuesStatus(report: TelemetryReport): TelemetryStatus {
  if (report.summary.unresolvedIssues === 0) return "good";
  return report.issues.some((issue) => issue.level === "fatal") ? "critical" : "warning";
}

/**
 * Hallazgos priorizados para decidir: cada uno dice que pasa y que hacer.
 * Solo se emiten con evidencia en el periodo; sin trafico no se inventa nada.
 */
export function buildInsights(report: TelemetryReport): TelemetryInsight[] {
  const insights: TelemetryInsight[] = [];
  const { summary, slo, metrics, traces } = report;
  const totals = metrics.totals;

  if (summary.apiSuccessRate !== null && summary.apiSuccessRate < slo.successRatePercent) {
    insights.push({
      status: "critical",
      finding: `La API respondió con error 5xx en ${formatCount(summary.apiServerErrors)} de ${formatCount(summary.apiRequests)} peticiones (${formatPercent(summary.apiSuccessRate)} de éxito; el SLO es ${formatPercent(slo.successRatePercent)}).`,
      action: "Abre los issues de la API en Sentry y corrige la causa antes de liberar funciones nuevas.",
    });
  }

  const slowCritical = traces.endpoints.filter(
    (endpoint) => endpoint.critical && endpoint.p95Ms > slo.criticalLatencyP95Ms,
  );
  for (const endpoint of slowCritical) {
    insights.push({
      status: "critical",
      finding: `${endpoint.name} tarda ${formatMs(endpoint.p95Ms)} en el p95, arriba del objetivo de ${formatMs(slo.criticalLatencyP95Ms)}.`,
      action: "Revisa sus trazas en Sentry: busca consultas repetidas o lentas y prioriza optimizarla.",
    });
  }

  const opened = totals.orders_opened ?? 0;
  const checkouts = totals.checkouts_completed ?? 0;
  if (summary.checkoutConversion !== null && summary.checkoutConversion < 70) {
    insights.push({
      status: summary.checkoutConversion < 50 ? "critical" : "warning",
      finding: `Solo ${formatPercent(summary.checkoutConversion)} de las comandas abiertas se cobró (${formatCount(checkouts)} de ${formatCount(opened)}).`,
      action: "Pregunta a los restaurantes si cobran fuera del sistema o si dejan comandas abiertas; puede faltar capacitación en caja.",
    });
  }

  const loginFailures = totals.login_failures ?? 0;
  if (loginFailures >= 10) {
    insights.push({
      status: "warning",
      finding: `Hubo ${formatCount(loginFailures)} inicios de sesión fallidos.`,
      action: "Si se concentran en pocas horas, revisa el freno por IP y si alguien prueba contraseñas.",
    });
  }

  const queued = totals.offline_orders_queued ?? 0;
  const sent = totals.offline_orders_sent ?? 0;
  if (queued > sent) {
    insights.push({
      status: "warning",
      finding: `${formatCount(queued - sent)} pedidos de la app de clientes quedaron en cola sin conexión y no se han enviado.`,
      action: "Revisa la conectividad de los restaurantes afectados y el reintento de la cola.",
    });
  }

  const rejected = totals.orders_rejected ?? 0;
  if (rejected > 0) {
    insights.push({
      status: "warning",
      finding: `La API rechazó ${formatCount(rejected)} pedidos enviados desde la app de clientes.`,
      action: "Revisa si el menú publicado está desactualizado (productos dados de baja o precios cambiados).",
    });
  }

  if (summary.apiRequests > 0 && summary.apiClientRejections / summary.apiRequests > 0.1) {
    insights.push({
      status: "warning",
      finding: `${formatPercent((100 * summary.apiClientRejections) / summary.apiRequests)} de las peticiones a la API terminaron en 4xx (${formatCount(summary.apiClientRejections)}).`,
      action: "No cuentan contra el SLA, pero muchos 401 suelen ser sesiones vencidas: revisa la renovación del token.",
    });
  }

  const fatal = report.issues.filter((issue) => issue.level === "fatal");
  if (fatal.length > 0) {
    insights.push({
      status: "critical",
      finding: `${fatal.length === 1 ? "Hay 1 issue fatal" : `Hay ${fatal.length} issues fatales`} sin resolver (${fatal.map((issue) => issue.shortId).join(", ")}).`,
      action: "Un fallo fatal cierra la app: asígnalo y atiéndelo como P2.",
    });
  }

  const order: Record<TelemetryInsight["status"], number> = { critical: 0, warning: 1, good: 2 };
  insights.sort((left, right) => order[left.status] - order[right.status]);

  if (insights.length === 0 && summary.apiRequests > 0) {
    insights.push({
      status: "good",
      finding: "La API cumple los objetivos de éxito y latencia del SLA en el periodo.",
      action: "Sin acciones urgentes. Revisa la tendencia de tráfico para planear capacidad.",
    });
  }

  return insights;
}

export interface LogMessageSummary {
  /** Una linea legible: el contexto y el motivo, sin stack ni JSON. */
  summary: string;
  /** El texto original cuando el resumen omitio algo; null si son iguales. */
  detail: string | null;
}

const SUMMARY_MAX = 140;

/**
 * Convierte un log crudo en una linea que se lee de un vistazo. Los logs de la
 * web suelen traer un prefijo ("Failed to proxy https://...") seguido de un
 * error serializado en JSON con su stack; el backend ademas los recorta, asi
 * que el JSON puede venir incompleto y no se parsea: se extrae el campo
 * "message" con una expresion regular. Las URLs se reducen a su ruta.
 */
export function summarizeLogMessage(raw: string): LogMessageSummary {
  const text = raw.trim();
  const jsonStart = text.indexOf("{");
  const head = (jsonStart >= 0 ? text.slice(0, jsonStart) : text.split(/\r?\n/)[0])
    .replace(/[\s:,-]+$/, "")
    .trim();
  const inner = text.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/)?.[1]
    ?.replace(/\\[nrt]/g, " ")
    .replace(/\\"/g, '"')
    .trim();

  let summary = [head, inner].filter((part) => part && part.length > 0).join(": ") || text;
  summary = summary
    .replace(/https?:\/\/[^\s/"]+(\/[^\s"]*)?/g, (_, path?: string) => path || "/")
    .replace(/\s+at\s+\S+\s*\([\s\S]*$/, "")
    .replace(/\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "$1…")
    .replace(/\s+/g, " ")
    .trim();
  if (summary.length > SUMMARY_MAX) {
    summary = `${summary.slice(0, SUMMARY_MAX - 1).trimEnd()}…`;
  }
  return { summary, detail: summary === text ? null : text };
}

/** Etiqueta en espanol de la severidad de un log de Sentry. */
export function logSeverityLabel(severity: string): string {
  switch (severity) {
    case "fatal":
      return "Fatal";
    case "error":
      return "Error";
    case "warn":
    case "warning":
      return "Advertencia";
    default:
      return severity;
  }
}
