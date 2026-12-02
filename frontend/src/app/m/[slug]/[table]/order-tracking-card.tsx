"use client";

import { useEffect, useState } from "react";
import { CheckIcon } from "lucide-react";

import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import {
  DINER_ITEM_STATUS_LABELS,
  TRACKING_STEPS,
  etaBasis,
  etaText,
  stageFromItems,
  stepIndex,
} from "@/lib/order-tracking";
import type { KitchenItemStatus, PublicOrderTracking } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Cada cuanto se consulta el avance mientras quede algo por entregar. */
const POLL_MS = 8_000;

interface OrderTrackingCardProps {
  slug: string;
  tableNumber: string | number;
  folio: string;
  /** Token publico del pedido; sin el se muestra el avance sin tiempo estimado. */
  token?: string;
  /** Platillos tal como los conoce la vista, para pintar algo mientras llega el seguimiento. */
  items: Array<{ name: string; quantity: number; status: KitchenItemStatus }>;
  isLight: boolean;
}

/**
 * Seguimiento del pedido para el comensal: en que paso va, que platillo falta
 * y cuando se espera que este listo. El tiempo sale del modelo local de
 * tiempos de cocina (historial real del restaurante); nada sale a terceros.
 */
export function OrderTrackingCard({ slug, tableNumber, folio, token, items, isLight }: OrderTrackingCardProps) {
  const [tracking, setTracking] = useState<PublicOrderTracking | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const stage = tracking?.stage ?? stageFromItems(items.map((item) => item.status));
  const finished = stage === "DELIVERED" || stage === "CANCELED";

  useEffect(() => {
    if (!token || finished) return;
    let active = true;
    async function load() {
      try {
        const next = await api.get<PublicOrderTracking>(endpoints.publicMenu.tracking(slug, token!));
        if (active) setTracking(next);
      } catch {
        // Sin red o pedido ya cerrado: se queda el ultimo estado conocido.
      }
    }
    load();
    const id = setInterval(load, POLL_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [slug, token, finished]);

  // El texto "Listo en ~N min" avanza solo, sin esperar al siguiente sondeo.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const shownItems = tracking?.items ?? items;
  const current = stepIndex(stage);
  const eta = stage === "RECEIVED" || stage === "PREPARING" ? etaText(tracking?.estimatedReadyAt ?? null, now) : null;

  const headline =
    stage === "DELIVERED"
      ? "¡Buen provecho! Tu pedido ya está en tu mesa."
      : stage === "READY"
        ? "Tu pedido está listo; el mesero lo lleva a tu mesa."
        : stage === "CANCELED"
          ? "Este pedido se canceló. Si es un error, llama al mesero."
          : stage === "PREPARING"
            ? "La cocina está preparando tu pedido."
            : "La cocina recibió tu pedido.";

  return (
    <section
      aria-label="Seguimiento de tu pedido"
      className={cn(
        "mx-4 mt-4 rounded-3xl border p-4 shadow-lg",
        isLight ? "border-stone-200 bg-white text-stone-900" : "border-neutral-800 bg-neutral-900/80 text-neutral-100",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-extrabold tracking-wide uppercase">Tu pedido · Mesa {tableNumber}</p>
        <span className={cn("font-mono text-xs", isLight ? "text-stone-500" : "text-neutral-400")}>{folio}</span>
      </div>

      <p className="mt-1.5 text-sm font-semibold" aria-live="polite">
        {headline}
      </p>
      {eta && (
        <p className="mt-1 text-lg font-bold" aria-live="polite">
          {eta}
        </p>
      )}

      {stage !== "CANCELED" && (
        <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Pasos del pedido">
          {TRACKING_STEPS.map((step, index) => {
            const done = index < current || stage === "DELIVERED";
            const active = index === current && stage !== "DELIVERED";
            return (
              <li key={step.stage} className="flex flex-col gap-1.5" aria-current={active ? "step" : undefined}>
                <span
                  className={cn(
                    "h-1.5 rounded-full",
                    done || active
                      ? "bg-emerald-500"
                      : isLight
                        ? "bg-stone-200"
                        : "bg-neutral-700",
                    active && "animate-pulse",
                  )}
                />
                <span
                  className={cn(
                    "flex items-center gap-1 text-[11px] font-semibold",
                    done || active ? "" : isLight ? "text-stone-400" : "text-neutral-500",
                  )}
                >
                  {done && <CheckIcon className="size-3" aria-hidden />}
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {shownItems.length > 0 && (
        <ul className={cn("mt-3 flex flex-col gap-1 border-t pt-3 text-sm", isLight ? "border-stone-100" : "border-neutral-800")}>
          {shownItems.map((item, index) => (
            <li key={`${item.name}-${index}`} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">
                {item.quantity} × {item.name}
              </span>
              <span
                className={cn(
                  "shrink-0 text-xs font-semibold",
                  item.status === "READY" || item.status === "DELIVERED"
                    ? "text-emerald-500"
                    : item.status === "IN_PREPARATION"
                      ? "text-amber-500"
                      : isLight
                        ? "text-stone-500"
                        : "text-neutral-400",
                )}
              >
                {DINER_ITEM_STATUS_LABELS[item.status]}
              </span>
            </li>
          ))}
        </ul>
      )}

      {eta && tracking && (
        <p className={cn("mt-3 text-[11px]", isLight ? "text-stone-500" : "text-neutral-400")}>
          {etaBasis(tracking.approximate, tracking.basedOnSamples)}
        </p>
      )}
    </section>
  );
}
