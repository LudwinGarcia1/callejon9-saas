/**
 * Utilidades para Menús Dinámicos por Horario (Desayuno / Comida / Cena / Happy Hour)
 * y saludo personalizado según la hora local del restaurante.
 */

export interface CategorySchedulePreset {
  id: string;
  label: string;
  emoji: string;
  availableFrom: string | null;
  availableUntil: string | null;
}

export const CATEGORY_SCHEDULE_PRESETS: ReadonlyArray<CategorySchedulePreset> = [
  { id: "all-day", label: "Todo el día", emoji: "🕒", availableFrom: null, availableUntil: null },
  { id: "breakfast", label: "Desayuno", emoji: "☀️", availableFrom: "07:00", availableUntil: "12:30" },
  { id: "lunch", label: "Comida", emoji: "🍽️", availableFrom: "12:30", availableUntil: "18:00" },
  { id: "dinner", label: "Cena", emoji: "🌙", availableFrom: "18:00", availableUntil: "23:30" },
  { id: "happy-hour", label: "Happy Hour", emoji: "🍹", availableFrom: "17:00", availableUntil: "20:00" },
];

export interface TimeGreeting {
  greeting: string;
  emoji: string;
  periodLabel: string;
  subtitle: string;
  hour: number;
  minute: number;
}

export interface CategoryAvailability {
  available: boolean;
  isScheduled: boolean;
  windowLabel: string | null;
}

function parseMinutes(hhmm?: string | null): number | null {
  if (!hhmm) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Obtiene hora y minuto local en la zona horaria del restaurante (fallback: hora del dispositivo). */
export function getLocalHourMinute(
  timezone?: string | null,
  now: Date = new Date(),
): { hour: number; minute: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone || undefined,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? now.getHours());
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? now.getMinutes());
    return { hour: rawHour === 24 ? 0 : rawHour, minute };
  } catch {
    return { hour: now.getHours(), minute: now.getMinutes() };
  }
}

/** Saludo contextual para el Menú QR según la hora actual del restaurante. */
export function getTimeBasedGreeting(
  timezone?: string | null,
  now: Date = new Date(),
): TimeGreeting {
  const { hour, minute } = getLocalHourMinute(timezone, now);

  if (hour >= 5 && hour < 12) {
    return {
      greeting: "¡Buenos días!",
      emoji: "☀️",
      periodLabel: "Carta de mañana",
      subtitle: "Desayunos y bebidas frescas disponibles ahora",
      hour,
      minute,
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      greeting: "¡Buenas tardes!",
      emoji: "🍽️",
      periodLabel: "Carta de comida",
      subtitle: "Especialidades del mediodía y tarde",
      hour,
      minute,
    };
  }
  if (hour >= 18 && hour < 22) {
    return {
      greeting: "¡Buenas noches!",
      emoji: "🌙",
      periodLabel: "Carta de cena",
      subtitle: "Platillos de noche y coctelería de la casa",
      hour,
      minute,
    };
  }
  return {
    greeting: "¡Buenas noches!",
    emoji: "✨",
    periodLabel: "Servicio nocturno",
    subtitle: "Sabores disponibles para cerrar la noche",
    hour,
    minute,
  };
}

/** Formatea la franja horaria de una categoría para mostrar en badges y tablas. */
export function formatCategoryWindow(
  availableFrom?: string | null,
  availableUntil?: string | null,
): string | null {
  if (!availableFrom?.trim() || !availableUntil?.trim()) {
    return null;
  }
  return `${availableFrom.trim()} – ${availableUntil.trim()}`;
}

/**
 * Evalúa si una categoría con franja horaria está activa en este momento.
 * Soporta tanto rangos diurnos (08:00–13:00) como nocturnos que cruzan medianoche (21:00–02:00).
 */
export function isCategoryAvailableNow(
  category: { availableFrom?: string | null; availableUntil?: string | null },
  timezone?: string | null,
  now: Date = new Date(),
): CategoryAvailability {
  const start = parseMinutes(category.availableFrom);
  const end = parseMinutes(category.availableUntil);
  if (start === null || end === null) {
    return { available: true, isScheduled: false, windowLabel: null };
  }

  const { hour, minute } = getLocalHourMinute(timezone, now);
  const current = hour * 60 + minute;
  const available =
    start < end
      ? current >= start && current < end
      : current >= start || current < end;

  return {
    available,
    isScheduled: true,
    windowLabel: formatCategoryWindow(category.availableFrom, category.availableUntil),
  };
}
