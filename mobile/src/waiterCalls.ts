import type { RestaurantTable, WaiterCall } from './api/types';

/**
 * La app no abre el canal en tiempo real de la web: consulta las llamadas
 * pendientes cada pocos segundos mientras la pantalla de mesas está abierta.
 */
export const WAITER_CALLS_POLL_MS = 5_000;

function callKey(call: WaiterCall): string {
  return `${call.tableId}:${call.calledAt}:${call.reason}`;
}

/**
 * Llamadas que todavía no se habían avisado en este teléfono; las marca como
 * avisadas en `announced`. Una mesa que vuelve a llamar, o que pide la cuenta
 * después de llamar, cuenta como nueva.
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

/** Mesas con un aviso pendiente y su motivo, para marcarlas en la cuadrícula. */
export function callingTables(calls: WaiterCall[], tables: RestaurantTable[]): Map<string, WaiterCall['reason']> {
  const known = new Set(tables.map((table) => table.id));
  return new Map(calls.filter((call) => known.has(call.tableId)).map((call) => [call.tableId, call.reason]));
}

/** Lo que la mesa pide, para la fila de avisos. */
export function describeCall(call: WaiterCall): string {
  const time = formatCallTime(call.calledAt);
  return call.reason === 'BILL'
    ? `Mesa ${call.tableNumber} · pide la cuenta desde las ${time}`
    : `Mesa ${call.tableNumber} · llamó a las ${time}`;
}

export function formatCallTime(calledAt: string): string {
  return new Date(calledAt).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
}
