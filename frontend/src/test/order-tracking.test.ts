import { describe, expect, it } from "vitest";

import { etaBasis, etaText, stageFromItems, stepIndex } from "@/lib/order-tracking";

const NOW = new Date("2026-12-01T20:00:00Z").getTime();

describe("seguimiento del pedido del comensal", () => {
  it("deduce el paso a partir de los platillos", () => {
    expect(stageFromItems(["PENDING", "PENDING"])).toBe("RECEIVED");
    expect(stageFromItems(["PENDING", "IN_PREPARATION"])).toBe("PREPARING");
    expect(stageFromItems(["READY", "DELIVERED"])).toBe("READY");
    expect(stageFromItems(["DELIVERED", "DELIVERED"])).toBe("DELIVERED");
    expect(stepIndex("PREPARING")).toBe(1);
  });

  it("redondea el tiempo hacia arriba y no promete precision de mas", () => {
    expect(etaText(new Date(NOW + 11.2 * 60_000).toISOString(), NOW)).toMatch(/^Listo en ~12 min · aprox\. /);
    expect(etaText(new Date(NOW + 30_000).toISOString(), NOW)).toBe("Listo en un momento");
    expect(etaText(new Date(NOW + 90 * 60_000).toISOString(), NOW)).toMatch(/^Listo cerca de las /);
    expect(etaText(null, NOW)).toBeNull();
  });

  it("explica en que se basa la estimacion", () => {
    expect(etaBasis(false, 6)).toContain("6 pedidos anteriores");
    expect(etaBasis(true, 0)).toContain("aproximada");
  });
});
