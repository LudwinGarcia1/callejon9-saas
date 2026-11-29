import type { RestaurantTable, WaiterCall } from './api/types';

/**
 * La app no abre el canal en tiempo real de la web: consulta las llamadas
 * pendientes cada pocos segundos mientras la pantalla de mesas está abierta.
 */
export const WAITER_CALLS_POLL_MS = 5_000;

function callKey(call: WaiterCall): string {
  return `${call.tableId}:${call.calledAt}`;
}

/**
 * Llamadas que todavía no se habían avisado en este teléfono; las marca como
 * avisadas en `announced`. Una mesa que vuelve a llamar trae otra hora y
 * cuenta como nueva.
 */
export function takeNewCalls(announced: Set<string>, calls: WaiterCall[]): WaiterCall[] {
  const fresh = calls.filter((call) => !announced.has(callKey(call)));
  fresh.forEach((call) => announced.add(callKey(call)));
  return fresh;
}

/** La más reciente primero, como en la web. */
export function newestFirst(calls: WaiterCall[]): WaiterCall[] {
  return [...calls].sort((a, b) => b.calledAt.localeCompare(a.calledAt));
}

/** Mesas con una llamada pendiente, para marcarlas en la cuadrícula. */
export function callingTableIds(calls: WaiterCall[], tables: RestaurantTable[]): Set<string> {
  const known = new Set(tables.map((table) => table.id));
  return new Set(calls.map((call) => call.tableId).filter((id) => known.has(id)));
}

export function formatCallTime(calledAt: string): string {
  return new Date(calledAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
}
