/**
 * Sugerencias "suele pedirse con" a partir del mapa que calcula el servidor
 * con cuentas cobradas reales del restaurante. No inventa: si un platillo no
 * tiene acompanantes con evidencia suficiente, no se sugiere nada.
 */
export function companionsFor<T extends { id: string }>(
  sourceIds: string[],
  companions: Record<string, string[]>,
  menuItems: T[],
  excludeIds: string[] = [],
  limit = 3,
): T[] {
  const byId = new Map(menuItems.map((item) => [item.id, item]));
  const excluded = new Set([...sourceIds, ...excludeIds]);
  const result: T[] = [];
  for (const sourceId of sourceIds) {
    for (const companionId of companions[sourceId] ?? []) {
      const item = byId.get(companionId);
      if (item && !excluded.has(companionId)) {
        excluded.add(companionId);
        result.push(item);
        if (result.length >= limit) return result;
      }
    }
  }
  return result;
}
