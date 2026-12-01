"use client";

import {
  ClockIcon,
  CreditCardIcon,
  SparklesIcon,
  TargetIcon,
  TrendingUpIcon,
} from "lucide-react";

import { formatCurrency, formatIsoDate } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, type AnalyticsResponse } from "@/lib/types";

interface InsightItem {
  id: string;
  label: string;
  headline: string;
  detail: string;
  icon: typeof SparklesIcon;
}

/**
 * Genera conclusiones ejecutivas automaticas basadas en los datos reales del
 * periodo (Pareto 80/20, dia lider, franja pico y metodo preferido).
 */
export function AnalyticsInsights({ analytics }: { analytics: AnalyticsResponse }) {
  const insights: InsightItem[] = [];

  // 1. Insight Pareto 80/20
  if (analytics.pareto.length > 0) {
    const cutoff = analytics.pareto.findIndex((row) => row.cumulativeShare >= 80);
    const vitalCount = (cutoff === -1 ? analytics.pareto.length - 1 : cutoff) + 1;
    const star = analytics.pareto[0];
    insights.push({
      id: "pareto",
      label: "Principio 80/20",
      headline: `${vitalCount} ${vitalCount === 1 ? "producto impulsa" : "productos impulsan"} el núcleo de tus ventas`,
      detail: `“${star.productName}” lidera con ${star.revenueShare.toFixed(1)}% (${formatCurrency(star.revenue)}). Protege su inventario y destácalo en tu menú QR.`,
      icon: TargetIcon,
    });
  }

  // 2. Insight Mejor Dia
  const bestDay = analytics.salesByDay.reduce(
    (best, row) => (row.total > best.total ? row : best),
    { day: "", total: 0, count: 0 },
  );
  if (bestDay.total > 0) {
    insights.push({
      id: "best-day",
      label: "Día más fuerte",
      headline: `${formatIsoDate(bestDay.day)} · ${formatCurrency(bestDay.total)}`,
      detail: `Se cerraron ${bestDay.count} ${bestDay.count === 1 ? "cuenta" : "cuentas"} con ticket promedio de ${formatCurrency(bestDay.total / Math.max(1, bestDay.count))}.`,
      icon: TrendingUpIcon,
    });
  }

  // 3. Insight Hora Pico
  const hours = analytics.salesByHour ?? [];
  const peakHour = hours.reduce(
    (best, row) => (row.total > best.total ? row : best),
    { hour: 0, total: 0, count: 0 },
  );
  if (peakHour.total > 0) {
    const hStart = `${String(peakHour.hour).padStart(2, "0")}:00`;
    const hEnd = `${String((peakHour.hour + 1) % 24).padStart(2, "0")}:00`;
    insights.push({
      id: "peak-hour",
      label: "Franja de mayor demanda",
      headline: `Pico entre ${hStart} y ${hEnd}`,
      detail: `Concentró ${formatCurrency(peakHour.total)} en ${peakHour.count} ${peakHour.count === 1 ? "cuenta" : "cuentas"}. Ideal para reforzar cocina y piso.`,
      icon: ClockIcon,
    });
  }

  // 4. Insight Metodo Dominante
  if (analytics.paymentMix.length > 0) {
    const dominant = analytics.paymentMix[0];
    insights.push({
      id: "payment",
      label: "Preferencia de cobro",
      headline: `${PAYMENT_METHOD_LABELS[dominant.method]} domina con ${dominant.share.toFixed(1)}%`,
      detail: `Sumó ${formatCurrency(dominant.total)} en ${dominant.count} ${dominant.count === 1 ? "operación" : "operaciones"} durante el rango analizado.`,
      icon: CreditCardIcon,
    });
  }

  if (insights.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Inteligencia del periodo"
      className="rounded-2xl border border-brand/25 bg-gradient-to-br from-brand/10 via-card to-card p-4 sm:p-5 shadow-xs"
    >
      <div className="mb-3.5 flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-lg bg-brand text-brand-foreground shadow-xs">
          <SparklesIcon className="size-4" />
        </span>
        <div>
          <h2 className="font-display text-base font-bold leading-tight text-foreground">
            Inteligencia del periodo
          </h2>
          <p className="text-xs text-muted-foreground">
            Hallazgos accionables calculados automáticamente con tus ventas reales.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {insights.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.id}
              className="flex flex-col gap-1.5 rounded-xl border border-border/70 bg-card/85 p-3.5 backdrop-blur-xs transition-all hover:border-brand/40"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
                <Icon className="size-3.5 shrink-0" />
                <span>{item.label}</span>
              </div>
              <p className="text-sm font-bold leading-snug text-foreground">{item.headline}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">{item.detail}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
