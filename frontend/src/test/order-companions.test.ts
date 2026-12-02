import { describe, expect, it } from "vitest";

import { companionsFor } from "@/lib/order-companions";

const menu = [{ id: "taco" }, { id: "horchata" }, { id: "flan" }, { id: "refresco" }];

describe("suele pedirse con", () => {
  it("toma los acompañantes en orden y sin repetir lo ya elegido", () => {
    const companions = { taco: ["horchata", "flan"], flan: ["horchata", "refresco"] };
    expect(companionsFor(["taco", "flan"], companions, menu).map((i) => i.id)).toEqual(["horchata", "refresco"]);
  });

  it("no sugiere nada sin evidencia ni productos fuera del menú", () => {
    expect(companionsFor(["taco"], {}, menu)).toEqual([]);
    expect(companionsFor(["taco"], { taco: ["dado-de-baja"] }, menu)).toEqual([]);
  });

  it("respeta el límite", () => {
    expect(companionsFor(["taco"], { taco: ["horchata", "flan", "refresco"] }, menu, [], 2)).toHaveLength(2);
  });
});
