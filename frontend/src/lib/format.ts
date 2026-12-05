/**
 * El backend serializa `BigDecimal` como numero JSON, asi que 499.00 llega
 * como 499. Estos formatters son solo para presentacion: nunca se debe hacer
 * aritmetica de dinero con estos valores, salvo una vista previa cosmetica
 * (por ejemplo una propina antes de confirmar el cobro) — el total
 * autoritativo siempre viene del servidor.
 */
import type { CurrencyCode } from "./types";

export interface CurrencyConfig {
  code: CurrencyCode;
  label: string;
  locale: string;
  symbol: string;
  cashBills: readonly number[];
}

export const SUPPORTED_CURRENCIES: ReadonlyArray<CurrencyConfig> = [
  { code: "MXN", label: "Peso mexicano (MXN)", locale: "es-MX", symbol: "$", cashBills: [100, 200, 500, 1000] },
  { code: "USD", label: "Dólar estadounidense (USD)", locale: "en-US", symbol: "$", cashBills: [10, 20, 50, 100] },
  { code: "COP", label: "Peso colombiano (COP)", locale: "es-CO", symbol: "$", cashBills: [10000, 20000, 50000, 100000] },
  { code: "EUR", label: "Euro (EUR)", locale: "es-ES", symbol: "€", cashBills: [10, 20, 50, 100] },
];

export const TIP_PRESET_TEMPLATES: ReadonlyArray<{ id: string; label: string; value: string }> = [
  { id: "standard", label: "Estándar (10% / 15% / 20%)", value: "10,15,20" },
  { id: "casual", label: "Casual / Cafetería (5% / 10% / 15%)", value: "5,10,15" },
  { id: "fine", label: "Alta cocina (15% / 18% / 20%)", value: "15,18,20" },
];

export function getCurrencyConfig(code?: string | null): CurrencyConfig {
  const normalized = (code || "MXN").trim().toUpperCase();
  return SUPPORTED_CURRENCIES.find((c) => c.code === normalized) ?? SUPPORTED_CURRENCIES[0];
}

export function parseTipPresets(raw?: string | null): number[] {
  if (!raw || !raw.trim()) {
    return [10, 15, 20];
  }
  const unique = new Set<number>();
  for (const part of raw.split(",")) {
    const n = Number(part.trim());
    if (Number.isInteger(n) && n >= 1 && n <= 50) {
      unique.add(n);
    }
  }
  const sorted = Array.from(unique).sort((a, b) => a - b).slice(0, 4);
  return sorted.length > 0 ? sorted : [10, 15, 20];
}

const currencyFormatterCache = new Map<string, Intl.NumberFormat>();
const roundedCurrencyFormatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(code?: string | null): Intl.NumberFormat {
  const config = getCurrencyConfig(code);
  const existing = currencyFormatterCache.get(config.code);
  if (existing) return existing;
  const created = new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: config.code,
  });
  currencyFormatterCache.set(config.code, created);
  return created;
}

function getRoundedFormatter(code?: string | null): Intl.NumberFormat {
  const config = getCurrencyConfig(code);
  const existing = roundedCurrencyFormatterCache.get(config.code);
  if (existing) return existing;
  const created = new Intl.NumberFormat(config.locale, {
    style: "currency",
    currency: config.code,
    maximumFractionDigits: 0,
  });
  roundedCurrencyFormatterCache.set(config.code, created);
  return created;
}

const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("es-MX", {
  hour: "2-digit",
  minute: "2-digit",
});

/** Formatea un monto en la moneda configurada del restaurante (default MXN, ej. `$499.00`). */
export function formatCurrency(amount: number, currencyCode?: string | null): string {
  return getFormatter(currencyCode).format(amount);
}

/**
 * Formatea un monto sin centavos, ej. `$1,000`. Solo para cifras que de por si
 * son redondas — los billetes sugeridos del bloque de efectivo en caja — donde
 * escribir `.00` seria ruido.
 */
export function formatRoundedCurrency(amount: number, currencyCode?: string | null): string {
  return getRoundedFormatter(currencyCode).format(amount);
}

/** Formatea una fecha ISO como fecha corta, ej. `28/07/2026`. */
export function formatShortDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

/** Formatea una fecha ISO como hora corta, ej. `14:05`. */
export function formatShortTime(iso: string): string {
  return timeFormatter.format(new Date(iso));
}

/**
 * Fecha de hoy en formato `yyyy-MM-dd`, para precargar un input `type="date"`.
 *
 * Se resuelve en la zona horaria del restaurante (`timezone` de la sesion,
 * CAL-19), NO en UTC. Con `toISOString()` la fecha se adelantaba un dia a
 * partir de las 18:00 en Mexico (UTC-6): el historial y el inventario abrian
 * pidiendo el dia siguiente y salian vacios a media cena. Es el mismo problema
 * que `BusinessCalendar` resuelve del lado del servidor. Sin zona (la sesion
 * aun no carga) se usa la del dispositivo.
 *
 * `en-CA` se usa porque su formato numerico corto ya es `yyyy-MM-dd`.
 */
export function todayIsoDate(timeZone?: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

/**
 * Formatea una fecha ISO *sin hora* (`yyyy-MM-dd`, ej. la de un dia de
 * `salesByDay`) como fecha corta, ej. `20/07/2026`.
 *
 * A diferencia de {@link formatShortDate}, arma la fecha con sus componentes
 * en vez de dejar que `new Date(iso)` la interprete como un instante UTC: si
 * se hiciera asi, en una zona detras de UTC (Mexico, UTC-6) la fecha se veria
 * corrida un dia hacia atras.
 */
export function formatIsoDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return dateFormatter.format(new Date(year, month - 1, day));
}
