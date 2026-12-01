"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";

import { Container } from "@/components/marketing/sections";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import {
  COMPONENT_TEXT,
  OVERALL_TEXT,
  dayTone,
  formatAvailability,
  formatDay,
  type DayTone,
} from "@/lib/public-status";
import type { PublicServiceStatus, PublicStatusResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const TONE_CLASS: Record<DayTone, string> = {
  good: "bg-emerald-500",
  warning: "bg-amber-400",
  critical: "bg-red-500",
  empty: "bg-mk-border",
};

/**
 * Pagina publica de estado. Se consulta sin sesion y solo muestra agregados:
 * si los componentes responden ahora y, por dia, el porcentaje de peticiones
 * sin error del servidor y la latencia p95 de la API.
 */
export function StatusView() {
  const statusQuery = useQuery({
    queryKey: ["public", "status"],
    queryFn: () => api.get<PublicStatusResponse>(endpoints.publicMenu.status()),
    refetchInterval: 60_000,
    retry: 1,
  });

  const data = statusQuery.data;
  // Si la API no responde, la pagina igual carga: eso ya es informacion.
  const overall: PublicServiceStatus | null = statusQuery.isError ? "OUTAGE" : (data?.overall ?? null);

  return (
    <Container className="py-12 sm:py-16">
      <div className="mx-auto max-w-[760px]">
        <p className="text-[13px] font-medium text-mk-muted">Estado del servicio</p>
        <h1 className="mt-2 text-[34px] leading-tight font-semibold tracking-[-0.03em] text-mk-ink sm:text-[44px]">
          RestoHub
        </h1>

        <div
          className={cn(
            "mt-6 flex items-center gap-3 rounded-xl border px-4 py-4",
            overall === "OUTAGE"
              ? "border-red-200 bg-red-50"
              : overall === "DEGRADED"
                ? "border-amber-200 bg-amber-50"
                : "border-emerald-200 bg-emerald-50",
          )}
          role="status"
          aria-live="polite"
        >
          <StatusIcon status={overall ?? "OPERATIONAL"} large />
          <div>
            <p className="font-semibold text-mk-ink">
              {overall ? OVERALL_TEXT[overall] : "Consultando el estado…"}
            </p>
            {data && (
              <p className="text-[13px] text-mk-muted">
                Última revisión{" "}
                {new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit" }).format(
                  new Date(data.checkedAt),
                )}
                ; se actualiza cada minuto.
              </p>
            )}
            {statusQuery.isError && (
              <p className="text-[13px] text-mk-muted">La API no respondió a esta consulta.</p>
            )}
          </div>
        </div>

        {data && (
          <>
            <section aria-labelledby="componentes" className="mt-10">
              <h2 id="componentes" className="text-[15px] font-semibold text-mk-ink">
                Componentes
              </h2>
              <ul className="mt-3 divide-y divide-mk-border rounded-xl border border-mk-border bg-mk-surface">
                <li className="flex items-center justify-between gap-4 px-4 py-3">
                  <div>
                    <p className="text-[14px] font-medium text-mk-ink">Sitio web</p>
                    <p className="text-[13px] text-mk-muted">Estás viendo esta página</p>
                  </div>
                  <ComponentStatus status="OPERATIONAL" />
                </li>
                {data.components.map((component) => (
                  <li key={component.name} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div>
                      <p className="text-[14px] font-medium text-mk-ink">{component.name}</p>
                      <p className="text-[13px] text-mk-muted">{component.detail}</p>
                    </div>
                    <ComponentStatus status={component.status} />
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="historial" className="mt-10">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="historial" className="text-[15px] font-semibold text-mk-ink">
                  Disponibilidad de la API · últimos 90 días
                </h2>
                {data.history.available && (
                  <p className="text-[14px] text-mk-text">
                    <span className="font-semibold">{formatAvailability(data.history.availability90d)}</span>
                    <span className="text-mk-muted"> · objetivo {data.history.sloPercent} %</span>
                  </p>
                )}
              </div>

              {data.history.available && data.history.days.length > 0 ? (
                <>
                  <ol
                    className="mt-4 flex h-10 items-stretch gap-[2px]"
                    aria-label="Disponibilidad por día, del más antiguo al más reciente"
                  >
                    {data.history.days.map((day) => {
                      const tone = dayTone(day.availability, data.history.sloPercent);
                      const label = `${formatDay(day.date)}: ${formatAvailability(day.availability)}${
                        day.p95Ms !== null ? ` · p95 ${Math.round(day.p95Ms)} ms` : ""
                      }`;
                      return (
                        <li key={day.date} className="min-w-0 flex-1" title={label}>
                          <span className={cn("block h-full rounded-[2px]", TONE_CLASS[tone])} />
                          <span className="sr-only">{label}</span>
                        </li>
                      );
                    })}
                  </ol>
                  <div className="mt-2 flex justify-between text-[12px] text-mk-muted">
                    <span>{formatDay(data.history.days[0].date)}</span>
                    <span>Hoy</span>
                  </div>
                  <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-mk-muted">
                    <Legend tone="good" label={`Cumple el objetivo (≥ ${data.history.sloPercent} %)`} />
                    <Legend tone="warning" label="Ligeramente abajo" />
                    <Legend tone="critical" label="Incidente" />
                    <Legend tone="empty" label="Sin tráfico" />
                  </ul>
                </>
              ) : (
                <p className="mt-3 text-[14px] text-mk-muted">
                  El historial aún no está disponible; el estado actual sí se revisa en vivo.
                </p>
              )}

              <p className="mt-6 text-[13px] leading-relaxed text-mk-muted">
                La disponibilidad es el porcentaje de peticiones a la API que no terminaron en un error del servidor
                (5xx), medido por día en producción. Los rechazos esperados, como una sesión vencida, no cuentan como
                falla. Esta página no muestra datos de ningún restaurante.
              </p>
            </section>
          </>
        )}
      </div>
    </Container>
  );
}

function StatusIcon({ status, large = false }: { status: PublicServiceStatus; large?: boolean }) {
  const className = cn("shrink-0", large ? "size-6" : "size-4");
  if (status === "OUTAGE") return <CircleAlert className={cn(className, "text-red-600")} aria-hidden />;
  if (status === "DEGRADED") return <TriangleAlert className={cn(className, "text-amber-600")} aria-hidden />;
  return <CircleCheck className={cn(className, "text-emerald-600")} aria-hidden />;
}

function ComponentStatus({ status }: { status: PublicServiceStatus }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-mk-text">
      <StatusIcon status={status} />
      {COMPONENT_TEXT[status]}
    </span>
  );
}

function Legend({ tone, label }: { tone: DayTone; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span className={cn("inline-block size-2.5 rounded-[2px]", TONE_CLASS[tone])} aria-hidden />
      {label}
    </li>
  );
}
