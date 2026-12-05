import { describe, expect, it } from "vitest";
import {
  formatCategoryWindow,
  getTimeBasedGreeting,
  isCategoryAvailableNow,
} from "@/lib/menu-schedule";

describe("menu-schedule (Menús Dinámicos por Horario)", () => {
  it("devuelve saludo personalizado según la hora local del restaurante", () => {
    // 09:30 en America/Mexico_City (UTC-6 -> 15:30Z)
    const morning = getTimeBasedGreeting("America/Mexico_City", new Date("2026-12-01T15:30:00Z"));
    expect(morning.greeting).toBe("¡Buenos días!");
    expect(morning.emoji).toBe("☀️");

    // 14:15 en America/Mexico_City (20:15Z)
    const lunch = getTimeBasedGreeting("America/Mexico_City", new Date("2026-12-01T20:15:00Z"));
    expect(lunch.greeting).toBe("¡Buenas tardes!");

    // 20:00 en America/Mexico_City (02:00Z del día siguiente)
    const dinner = getTimeBasedGreeting("America/Mexico_City", new Date("2026-12-02T02:00:00Z"));
    expect(dinner.greeting).toBe("¡Buenas noches!");
  });

  it("evalúa categorías con franja horaria diurna, nocturna y de todo el día", () => {
    const allDay = isCategoryAvailableNow(
      { availableFrom: null, availableUntil: null },
      "America/Mexico_City",
      new Date("2026-12-01T15:30:00Z"),
    );
    expect(allDay).toEqual({ available: true, isScheduled: false, windowLabel: null });

    // 09:30 hora CDMX: Desayunos (08:00-13:00) activo, Happy Hour (17:00-20:00) inactivo
    const morningDate = new Date("2026-12-01T15:30:00Z");
    const breakfast = isCategoryAvailableNow(
      { availableFrom: "08:00", availableUntil: "13:00" },
      "America/Mexico_City",
      morningDate,
    );
    expect(breakfast.available).toBe(true);
    expect(breakfast.isScheduled).toBe(true);
    expect(breakfast.windowLabel).toBe("08:00 – 13:00");

    const happyHourMorning = isCategoryAvailableNow(
      { availableFrom: "17:00", availableUntil: "20:00" },
      "America/Mexico_City",
      morningDate,
    );
    expect(happyHourMorning.available).toBe(false);

    // 18:15 hora CDMX (00:15Z): Happy Hour activo
    const happyHourEvening = isCategoryAvailableNow(
      { availableFrom: "17:00", availableUntil: "20:00" },
      "America/Mexico_City",
      new Date("2026-12-02T00:15:00Z"),
    );
    expect(happyHourEvening.available).toBe(true);

    // Rango nocturno que cruza medianoche (21:00–02:00) a la 01:00 CDMX (07:00Z)
    const lateNight = isCategoryAvailableNow(
      { availableFrom: "21:00", availableUntil: "02:00" },
      "America/Mexico_City",
      new Date("2026-12-02T07:00:00Z"),
    );
    expect(lateNight.available).toBe(true);
  });

  it("formatea correctamente la etiqueta de ventana horaria", () => {
    expect(formatCategoryWindow("08:00", "13:00")).toBe("08:00 – 13:00");
    expect(formatCategoryWindow(null, null)).toBeNull();
  });
});
