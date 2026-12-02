import type { PublicServiceStatus } from "./types";

export type DayTone = "good" | "warning" | "critical" | "empty";

/**
 * Color de un dia en la barra de 90 dias. Verde si cumple el SLO; ambar si
 * falla por poco (hasta un punto abajo); rojo si falla por mas; gris sin trafico.
 */
export function dayTone(availability: number | null, sloPercent: number): DayTone {
  if (availability === null) return "empty";
  if (availability >= sloPercent) return "good";
  return availability >= sloPercent - 1 ? "warning" : "critical";
}

export const OVERALL_TEXT: Record<PublicServiceStatus, string> = {
  OPERATIONAL: "Todos los sistemas funcionan con normalidad",
  DEGRADED: "Funcionando con errores por encima de lo normal",
  OUTAGE: "Hay una interrupción del servicio",
};

export const COMPONENT_TEXT: Record<PublicServiceStatus, string> = {
  OPERATIONAL: "Operativo",
  DEGRADED: "Degradado",
  OUTAGE: "Interrumpido",
};

const percent = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatAvailability(value: number | null): string {
  return value === null ? "Sin datos" : `${percent.format(value)} %`;
}

/** Fecha corta del dia (UTC, como la agrupa el servidor). */
export function formatDay(isoDate: string): string {
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}
