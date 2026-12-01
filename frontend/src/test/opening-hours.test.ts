import { describe, expect, it } from "vitest";
import { evaluateOpenStatus, parseOpeningHours } from "../lib/opening-hours";

describe("opening-hours (Estado Abierto ahora / Cerrado)", () => {
  it("detecta estado Abierto ahora dentro del horario en la zona horaria del restaurante", () => {
    // 2026-12-01 es Martes; 19:30 UTC = 13:30 en America/Mexico_City (UTC-6)
    const tuesdayAfternoon = new Date("2026-12-01T19:30:00Z");
    const status = evaluateOpenStatus("Mar–Dom · 13:00 a 23:00", "America/Mexico_City", tuesdayAfternoon);

    expect(status.isOpen).toBe(true);
    expect(status.badgeLabel).toBe("Abierto ahora");
    expect(status.detail).toBe("Cierra a las 23:00");
  });

  it("detecta Cerrado en día de descanso y calcula cuándo vuelve a abrir", () => {
    // 2026-11-30 es Lunes; 20:00 UTC = 14:00 en America/Mexico_City
    const mondayAfternoon = new Date("2026-11-30T20:00:00Z");
    const status = evaluateOpenStatus("Mar–Dom · 13:00 a 23:00", "America/Mexico_City", mondayAfternoon);

    expect(status.isOpen).toBe(false);
    expect(status.badgeLabel).toBe("Cerrado ahora");
    expect(status.detail).toBe("Abre mañana a las 13:00");
  });

  it("soporta múltiples segmentos y horarios nocturnos que cruzan la medianoche", () => {
    // Domingo 01:00 AM en Mexico_City (07:00Z) — todavía dentro del turno Vie-Sáb 18:00 a 02:00
    const sunday1am = new Date("2026-12-06T07:00:00Z");
    const status = evaluateOpenStatus(
      "Mié–Jue 18:00 a 00:00 | Vie–Sáb 18:00 a 02:00",
      "America/Mexico_City",
      sunday1am,
    );

    expect(status.isOpen).toBe(true);
    expect(status.badgeLabel).toBe("Abierto ahora");
    expect(status.detail).toBe("Cierra a las 02:00");
    expect(status.segments).toHaveLength(2);
  });

  it("retorna isOpen null si el texto no contiene horarios parseables", () => {
    expect(parseOpeningHours("Consulta en Instagram")).toHaveLength(0);
    const status = evaluateOpenStatus("Consulta en Instagram", "America/Mexico_City");
    expect(status.isOpen).toBeNull();
  });
});
