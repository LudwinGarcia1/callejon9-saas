import { describe, expect, it } from "vitest";

import { dayTone, formatAvailability } from "@/lib/public-status";

describe("pagina publica de estado", () => {
  it("colorea cada dia contra el objetivo", () => {
    expect(dayTone(99.9, 99.5)).toBe("good");
    expect(dayTone(99.0, 99.5)).toBe("warning");
    expect(dayTone(97, 99.5)).toBe("critical");
    expect(dayTone(null, 99.5)).toBe("empty");
  });

  it("formatea la disponibilidad con dos decimales", () => {
    expect(formatAvailability(99.987)).toBe("99.99 %");
    expect(formatAvailability(null)).toBe("Sin datos");
  });
});
