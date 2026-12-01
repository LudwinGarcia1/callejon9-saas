import type { KitchenItemStatus, TrackingStage } from "./types";

/** Los cuatro pasos visibles para el comensal, en orden. CANCELED se muestra aparte. */
export const TRACKING_STEPS: Array<{ stage: Exclude<TrackingStage, "CANCELED">; label: string }> = [
  { stage: "RECEIVED", label: "Recibido" },
  { stage: "PREPARING", label: "En cocina" },
  { stage: "READY", label: "Listo" },
  { stage: "DELIVERED", label: "Entregado" },
];

export const DINER_ITEM_STATUS_LABELS: Record<KitchenItemStatus, string> = {
  PENDING: "En espera",
  IN_PREPARATION: "Preparándose",
  READY: "Listo",
  DELIVERED: "Entregado",
};

/** Paso a partir de los platillos, cuando aun no llega la respuesta del seguimiento. */
export function stageFromItems(statuses: KitchenItemStatus[]): TrackingStage {
  if (statuses.length === 0) return "RECEIVED";
  if (statuses.every((status) => status === "DELIVERED")) return "DELIVERED";
  if (statuses.every((status) => status === "READY" || status === "DELIVERED")) return "READY";
  return statuses.some((status) => status !== "PENDING") ? "PREPARING" : "RECEIVED";
}

export function stepIndex(stage: TrackingStage): number {
  return TRACKING_STEPS.findIndex((step) => step.stage === stage);
}

/**
 * Texto del tiempo estimado. Redondea hacia arriba (mejor llegar antes de lo
 * prometido) y no promete precision que no tiene: pasados los 60 minutos solo
 * dice la hora.
 */
export function etaText(estimatedReadyAt: string | null, now: number): string | null {
  if (!estimatedReadyAt) return null;
  const target = new Date(estimatedReadyAt).getTime();
  const minutes = Math.ceil((target - now) / 60_000);
  const clock = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit" }).format(target);
  if (minutes <= 1) return "Listo en un momento";
  if (minutes > 60) return `Listo cerca de las ${clock}`;
  return `Listo en ~${minutes} min · aprox. ${clock}`;
}

/** Explica en que se basa la estimacion, sin jerga. */
export function etaBasis(approximate: boolean, samples: number): string {
  if (approximate || samples === 0) {
    return "Estimación aproximada: este restaurante aún tiene poco historial de estos platillos.";
  }
  return `Calculado con ${samples} ${samples === 1 ? "pedido anterior" : "pedidos anteriores"} de estos platillos y la carga actual de cocina.`;
}
