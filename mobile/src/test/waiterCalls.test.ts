import { describe, expect, it } from 'vitest';
import type { RestaurantTable, WaiterCall } from '../api/types';
import { callingTableIds, newestFirst, takeNewCalls } from '../waiterCalls';

const call = (tableId: string, tableNumber: number, calledAt: string): WaiterCall => ({ tableId, tableNumber, calledAt });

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
    const ids = callingTableIds([call('t7', 7, '2026-11-29T18:00:00Z'), call('tx', 9, '2026-11-29T18:00:00Z')], tables);
    expect([...ids]).toEqual(['t7']);
  });
});
