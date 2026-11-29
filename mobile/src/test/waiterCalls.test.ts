import { describe, expect, it } from 'vitest';
import type { RestaurantTable, WaiterCall } from '../api/types';
import { callingTables, describeCall, newestFirst, takeNewCalls } from '../waiterCalls';

const call = (tableId: string, tableNumber: number, calledAt: string, reason: WaiterCall['reason'] = 'WAITER'): WaiterCall =>
  ({ tableId, tableNumber, calledAt, reason });

describe('llamadas al mesero en la app', () => {
  it('avisa cada llamada una sola vez y de nuevo si la mesa vuelve a llamar', () => {
    const announced = new Set<string>();
    const first = [call('t7', 7, '2026-11-29T18:00:00Z')];

    expect(takeNewCalls(announced, first)).toHaveLength(1);
    expect(takeNewCalls(announced, first)).toHaveLength(0);
    expect(takeNewCalls(announced, [call('t7', 7, '2026-11-29T18:05:00Z')])).toHaveLength(1);
  });

  it('ordena la más reciente primero', () => {
    const sorted = newestFirst([call('t3', 3, '2026-11-29T18:00:00Z'), call('t7', 7, '2026-11-29T18:02:00Z')]);
    expect(sorted.map((c) => c.tableNumber)).toEqual([7, 3]);
  });

  it('marca solo las mesas que existen en la cuadrícula', () => {
    const tables = [{ id: 't7', number: 7, capacity: 4, status: 'OCCUPIED', waiterId: null, active: true }] as RestaurantTable[];
    const calling = callingTables([call('t7', 7, '2026-11-29T18:00:00Z', 'BILL'), call('tx', 9, '2026-11-29T18:00:00Z')], tables);
    expect([...calling]).toEqual([['t7', 'BILL']]);
  });

  it('avisa otra vez si la mesa que llamó ahora pide la cuenta', () => {
    const announced = new Set<string>();
    takeNewCalls(announced, [call('t7', 7, '2026-11-29T18:00:00Z')]);

    expect(takeNewCalls(announced, [call('t7', 7, '2026-11-29T18:00:00Z', 'BILL')])).toHaveLength(1);
  });

  it('dice si la mesa llama al mesero o pide la cuenta', () => {
    expect(describeCall(call('t7', 7, '2026-11-29T18:00:00Z'))).toMatch(/^Mesa 7 · llamó a las /);
    expect(describeCall(call('t7', 7, '2026-11-29T18:00:00Z', 'BILL'))).toMatch(/^Mesa 7 · pide la cuenta desde las /);
  });
});
