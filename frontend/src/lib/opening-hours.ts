/**
 * Motor de horarios de apertura del restaurante.
 *
 * Parsea cadenas humanas en español o inglés como:
 *  - "Mar–Dom · 13:00 a 23:00 hrs"
 *  - "Lun-Vie 09:00-18:00 | Sáb-Dom 10:00-22:00"
 *  - "Todos los días 08:00 a 22:00"
 *  - "Vie–Sáb 18:00 a 02:00" (horarios que cruzan medianoche)
 *  - "13:00 a 23:00" (asume todos los días)
 *
 * Evalúa si el restaurante está abierto en la zona horaria del negocio (`timezone`).
 */

export interface OpeningRule {
  /** Días de la semana donde inicia el turno (0 = Dom, 1 = Lun ... 6 = Sáb). */
  days: number[];
  /** Minutos desde 00:00 (0..1439). */
  openMinutes: number;
  /** Minutos desde 00:00 (0..1439). Si closeMinutes <= openMinutes, cruza medianoche. */
  closeMinutes: number;
}

export interface OpenStatusResult {
  /** null cuando el texto no contiene un rango horario interpretable. */
  isOpen: boolean | null;
  badgeLabel: string;
  detail: string | null;
  segments: string[];
}

const DAY_NAMES_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const DAY_ALIASES: Record<string, number> = {
  dom: 0,
  domingo: 0,
  domingos: 0,
  sun: 0,
  sunday: 0,
  lun: 1,
  lunes: 1,
  mon: 1,
  monday: 1,
  mar: 2,
  martes: 2,
  tue: 2,
  tuesday: 2,
  mie: 3,
  miercoles: 3,
  wed: 3,
  wednesday: 3,
  jue: 4,
  jueves: 4,
  thu: 4,
  thursday: 4,
  vie: 5,
  viernes: 5,
  fri: 5,
  friday: 5,
  sab: 6,
  sabado: 6,
  sabados: 6,
  sat: 6,
  saturday: 6,
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function parseTimeToMinutes(hourStr: string, minStr: string | undefined, ampm: string | undefined): number | null {
  let hour = Number.parseInt(hourStr, 10);
  const minute = minStr ? Number.parseInt(minStr, 10) : 0;
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) {
    return null;
  }
  const mer = ampm?.toLowerCase().replace(/\./g, "").trim();
  if (mer === "pm" && hour < 12) hour += 12;
  if (mer === "am" && hour === 12) hour = 0;
  if (hour === 24 && minute === 0) return 0;
  if (hour < 0 || hour > 23) return null;
  return hour * 60 + minute;
}

export function formatMinutes(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function expandDayRange(start: number, end: number): number[] {
  const out: number[] = [];
  let cur = start;
  for (let guard = 0; guard < 7; guard++) {
    out.push(cur);
    if (cur === end) break;
    cur = (cur + 1) % 7;
  }
  return out;
}

function parseDaysFromSegment(segmentNorm: string): number[] {
  if (/todos\s+los\s+dias|diario|daily|24\/7|lunes\s+a\s+domingo/.test(segmentNorm)) {
    return [0, 1, 2, 3, 4, 5, 6];
  }

  const days = new Set<number>();
  const dayToken = "(?:domingos?|dom|lunes|lun|martes|mar|miercoles|mie|jueves|jue|viernes|vie|sabados?|sab|sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)";

  // 1) Rangos como "mar-dom", "mar a dom", "lun–vie"
  const rangeRegex = new RegExp(`\\b(${dayToken})\\s*(?:-|–|—|a|al|to)\\s*(${dayToken})\\b`, "g");
  let match: RegExpExecArray | null;
  let stripped = segmentNorm;
  while ((match = rangeRegex.exec(segmentNorm)) !== null) {
    const start = DAY_ALIASES[match[1]];
    const end = DAY_ALIASES[match[2]];
    if (start !== undefined && end !== undefined) {
      expandDayRange(start, end).forEach((d) => days.add(d));
    }
  }
  stripped = stripped.replace(rangeRegex, " ");

  // 2) Días sueltos como "vie, sab y dom"
  const singleRegex = new RegExp(`\\b(${dayToken})\\b`, "g");
  while ((match = singleRegex.exec(stripped)) !== null) {
    const d = DAY_ALIASES[match[1]];
    if (d !== undefined) days.add(d);
  }

  if (days.size === 0) {
    // Si solo escribió horas ("13:00 a 23:00"), asumimos todos los días
    return [0, 1, 2, 3, 4, 5, 6];
  }
  return Array.from(days).sort((a, b) => a - b);
}

export function parseOpeningHours(raw: string | null | undefined): OpeningRule[] {
  if (!raw || !raw.trim()) return [];
  const rawSegments = raw
    .split(/\||\n|;/)
    .map((s) => s.trim())
    .filter(Boolean);

  const rules: OpeningRule[] = [];
  const timeRangeRegex =
    /(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?\s*(?:-|–|—|a|hasta|to)\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/i;

  for (const seg of rawSegments) {
    const norm = normalize(seg);
    if (/24\s*h|24\/7|abierto\s+24/.test(norm)) {
      rules.push({ days: parseDaysFromSegment(norm), openMinutes: 0, closeMinutes: 0 });
      continue;
    }
    const timeMatch = timeRangeRegex.exec(norm);
    if (!timeMatch) continue;

    // Si solo el segundo valor trae am/pm (ej. "1 a 11 pm"), no interferimos con formato 24h
    const openMin = parseTimeToMinutes(timeMatch[1], timeMatch[2], timeMatch[3]);
    const closeMin = parseTimeToMinutes(timeMatch[4], timeMatch[5], timeMatch[6]);
    if (openMin === null || closeMin === null) continue;

    const daysPart = norm.slice(0, timeMatch.index).trim();
    const days = parseDaysFromSegment(daysPart);
    rules.push({ days, openMinutes: openMin, closeMinutes: closeMin });
  }

  return rules;
}

function getLocalDayAndMinutes(now: Date, timezone?: string | null): { day: number; minutes: number } {
  const tz = timezone?.trim() || "America/Mexico_City";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const wd = parts.find((p) => p.type === "weekday")?.value ?? "Mon";
    const hRaw = Number.parseInt(parts.find((p) => p.type === "hour")?.value ?? "0", 10);
    const mRaw = Number.parseInt(parts.find((p) => p.type === "minute")?.value ?? "0", 10);
    const hour = hRaw === 24 ? 0 : hRaw;
    return { day: weekdayMap[wd] ?? now.getDay(), minutes: hour * 60 + mRaw };
  } catch {
    return { day: now.getDay(), minutes: now.getHours() * 60 + now.getMinutes() };
  }
}

/**
 * Evalúa si el restaurante se encuentra abierto en este momento.
 */
export function evaluateOpenStatus(
  openingHours: string | null | undefined,
  timezone?: string | null,
  now: Date = new Date(),
): OpenStatusResult {
  const segments = (openingHours ?? "")
    .split(/\||\n|;/)
    .map((s) => s.trim())
    .filter(Boolean);

  const rules = parseOpeningHours(openingHours);
  if (rules.length === 0) {
    return { isOpen: null, badgeLabel: "", detail: null, segments };
  }

  const { day, minutes } = getLocalDayAndMinutes(now, timezone);
  const prevDay = (day + 6) % 7;

  // 1. Verificar si alguna regla está abierta ahora mismo
  for (const rule of rules) {
    const is24h = rule.openMinutes === 0 && rule.closeMinutes === 0;
    if (is24h && rule.days.includes(day)) {
      return { isOpen: true, badgeLabel: "Abierto ahora", detail: "Abierto 24 horas", segments };
    }

    const crossesMidnight = rule.closeMinutes <= rule.openMinutes;
    if (!crossesMidnight) {
      if (rule.days.includes(day) && minutes >= rule.openMinutes && minutes < rule.closeMinutes) {
        return {
          isOpen: true,
          badgeLabel: "Abierto ahora",
          detail: `Cierra a las ${formatMinutes(rule.closeMinutes)}`,
          segments,
        };
      }
    } else {
      // Turno nocturno que empezó hoy (ej. 18:00..23:59)
      if (rule.days.includes(day) && minutes >= rule.openMinutes) {
        return {
          isOpen: true,
          badgeLabel: "Abierto ahora",
          detail: `Cierra a las ${formatMinutes(rule.closeMinutes)}`,
          segments,
        };
      }
      // Turno nocturno que empezó ayer y cierra en la madrugada de hoy (ej. 00:00..02:00)
      if (rule.days.includes(prevDay) && minutes < rule.closeMinutes) {
        return {
          isOpen: true,
          badgeLabel: "Abierto ahora",
          detail: `Cierra a las ${formatMinutes(rule.closeMinutes)}`,
          segments,
        };
      }
    }
  }

  // 2. Cerrado: encontrar la próxima apertura más cercana
  let bestDelta = Number.POSITIVE_INFINITY;
  let bestDayOffset = 0;
  let bestOpenMin = 0;

  for (let offset = 0; offset <= 7; offset++) {
    const candidateDay = (day + offset) % 7;
    for (const rule of rules) {
      if (!rule.days.includes(candidateDay)) continue;
      const delta = offset * 1440 + (rule.openMinutes - minutes);
      if (delta > 0 && delta < bestDelta) {
        bestDelta = delta;
        bestDayOffset = offset;
        bestOpenMin = rule.openMinutes;
      }
    }
  }

  let detail: string | null = null;
  if (Number.isFinite(bestDelta)) {
    const timeStr = formatMinutes(bestOpenMin);
    if (bestDayOffset === 0) {
      detail = `Abre hoy a las ${timeStr}`;
    } else if (bestDayOffset === 1) {
      detail = `Abre mañana a las ${timeStr}`;
    } else {
      const nextDayName = DAY_NAMES_SHORT[(day + bestDayOffset) % 7];
      detail = `Abre el ${nextDayName} a las ${timeStr}`;
    }
  }

  return {
    isOpen: false,
    badgeLabel: "Cerrado ahora",
    detail,
    segments,
  };
}

export const OPENING_HOURS_PRESETS: ReadonlyArray<{ label: string; value: string }> = [
  { label: "Todos los días 13–23h", value: "Todos los días · 13:00 a 23:00" },
  { label: "Mar–Dom 13–23h", value: "Mar–Dom · 13:00 a 23:00" },
  { label: "Cafetería 08–20h", value: "Lun–Dom · 08:00 a 20:00" },
  { label: "Bar / Nocturno", value: "Mié–Jue 18:00 a 00:00 | Vie–Sáb 18:00 a 02:00" },
];
