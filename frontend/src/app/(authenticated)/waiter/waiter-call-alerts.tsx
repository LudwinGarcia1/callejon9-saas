"use client";

import { useEffect, useState } from "react";
import { BellRing, ReceiptText, WifiOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { WAITER_CALLS_POLL_MS, useWaiterCalls } from "@/hooks/use-waiter-calls";
import { formatShortTime } from "@/lib/format";

/** Margen antes de avisar que no hay canal: al abrir la pantalla tarda en conectar. */
export const OFFLINE_NOTICE_DELAY_MS = 5_000;

/**
 * Franja con las mesas que llamaron al mesero o pidieron la cuenta y nadie ha
 * atendido. Va arriba
 * de cualquier pantalla del mesero, para que la llamada no se pierda si el
 * aviso emergente se cerro o el mesero estaba dentro de una comanda.
 *
 * Si el canal en tiempo real no conecta, lo dice: las llamadas siguen
 * llegando, pero por consulta y con unos segundos de retraso.
 */
export function WaiterCallAlerts() {
  const { calls, connected, dismiss } = useWaiterCalls();
  const offline = useDelayedOffline(connected);

  if (calls.length === 0 && !offline) {
    return (
      <section aria-label="Mesas que llaman al mesero" aria-live="polite" className="sr-only">
        Sin mesas llamando.
      </section>
    );
  }

  return (
    <section
      aria-label="Mesas que llaman al mesero"
      aria-live="polite"
      data-tone="amber"
      className="space-y-2 border-b border-[var(--tone-border)] bg-[var(--tone-bg)] px-[18px] py-3 sm:px-5 lg:px-8"
    >
      {offline && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <WifiOff aria-hidden className="size-4 shrink-0" />
          Sin conexión en tiempo real. Las llamadas de las mesas se revisan cada {WAITER_CALLS_POLL_MS / 1000} s.
        </p>
      )}
      {calls.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {calls.map((call) => (
            <li
              key={call.tableId}
              className="flex items-center gap-3 rounded-md border border-[var(--tone-border)] bg-card py-1.5 pr-1.5 pl-3"
            >
              {call.reason === "BILL" ? (
                <ReceiptText aria-hidden className="size-4 text-[var(--tone)]" />
              ) : (
                <BellRing aria-hidden className="size-4 text-[var(--tone)]" />
              )}
              <span className="text-sm">
                <span className="font-medium">Mesa {call.tableNumber}</span>
                <span className="text-muted-foreground">
                  {call.reason === "BILL"
                    ? ` · pide la cuenta desde las ${formatShortTime(call.calledAt)}`
                    : ` · llamó a las ${formatShortTime(call.calledAt)}`}
                </span>
              </span>
              <Button
                size="sm"
                variant="outline"
                className="h-11 lg:h-8"
                aria-label={`Marcar como atendida la mesa ${call.tableNumber}`}
                onClick={() => dismiss(call.tableId)}
              >
                Atendida
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** `true` solo si el canal lleva {@link OFFLINE_NOTICE_DELAY_MS} sin conectar. */
function useDelayedOffline(connected: boolean): boolean {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (connected) {
      setOffline(false);
      return;
    }
    const timer = setTimeout(() => setOffline(true), OFFLINE_NOTICE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [connected]);
  return offline;
}
