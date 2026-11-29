"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatShortTime } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import { connectWaiterCallChannel } from "@/lib/realtime";
import type { WaiterCallResponse } from "@/lib/types";

/** Lo que dura el aviso emergente; la llamada sigue en la franja hasta atenderla. */
export const WAITER_CALL_TOAST_MS = 15_000;

/** Sin canal en tiempo real, la consulta es la unica via: se repite seguido. */
export const WAITER_CALLS_POLL_MS = 5_000;

/**
 * Con canal, las llamadas nuevas llegan al instante; la consulta solo
 * recoge las que otro mesero marco como atendidas.
 */
export const WAITER_CALLS_POLL_LIVE_MS = 10_000;

interface WaiterCallsValue {
  /** Llamadas sin atender, la mas reciente primero; una por mesa. */
  calls: WaiterCallResponse[];
  /** Si el canal en tiempo real esta abierto. Sin el, las llamadas llegan por consulta. */
  connected: boolean;
  dismiss: (tableId: string) => void;
}

const WaiterCallsContext = createContext<WaiterCallsValue>({
  calls: [],
  connected: false,
  dismiss: () => {},
});

/** Texto del aviso según el motivo: la cuenta pide llevar el ticket. */
export function waiterCallTitle(call: WaiterCallResponse): string {
  return call.reason === "BILL"
    ? `Mesa ${call.tableNumber} pide la cuenta`
    : `Mesa ${call.tableNumber} llama al mesero`;
}

function toastId(tableId: string): string {
  return `waiter-call-${tableId}`;
}

function withCall(current: WaiterCallResponse[] | undefined, call: WaiterCallResponse): WaiterCallResponse[] {
  return [call, ...(current ?? []).filter((pending) => pending.tableId !== call.tableId)];
}

function newestFirst(calls: WaiterCallResponse[]): WaiterCallResponse[] {
  return [...calls].sort((a, b) => b.calledAt.localeCompare(a.calledAt));
}

/**
 * Llamadas al mesero del restaurante de la sesion, compartidas por las
 * pantallas del mesero.
 *
 * La lista sale del backend, que guarda cada llamada hasta que alguien la
 * atiende: una mesa que llamo mientras esta pantalla estaba cerrada,
 * reconectando o sin canal (el plan del frontend admite pocas conexiones en
 * tiempo real a la vez) aparece igual. El canal solo la adelanta. Cada
 * llamada nueva, llegue por donde llegue, muestra un aviso emergente una vez;
 * «Atendida» la quita para todos los meseros.
 */
export function WaiterCallsProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const tenantId = user?.tenantId;
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  /** Mesa -> hora y motivo ya avisados, para no repetir el aviso en cada consulta. */
  const announced = useRef(new Map<string, string>());

  const pendingQuery = useQuery({
    queryKey: queryKeys.waiterCalls.pending(),
    queryFn: () => api.get<WaiterCallResponse[]>(endpoints.waiterCalls.pending()),
    enabled: Boolean(tenantId),
    refetchInterval: connected ? WAITER_CALLS_POLL_LIVE_MS : WAITER_CALLS_POLL_MS,
    refetchIntervalInBackground: true,
  });
  const calls = useMemo(() => newestFirst(pendingQuery.data ?? []), [pendingQuery.data]);

  useEffect(() => {
    if (!tenantId) {
      return;
    }
    const key = queryKeys.waiterCalls.pending();
    return connectWaiterCallChannel({
      tenantId,
      onEvent: (call) => {
        // Una consulta en curso, iniciada antes de la llamada, la borraria al volver.
        void queryClient.cancelQueries({ queryKey: key }).then(() => {
          queryClient.setQueryData<WaiterCallResponse[]>(key, (current) => withCall(current, call));
        });
      },
      onConnectionChange: (isConnected) => {
        setConnected(isConnected);
        if (isConnected) {
          // Al (re)conectar se recupera lo que llego mientras no habia canal.
          void queryClient.invalidateQueries({ queryKey: key });
        }
      },
    });
  }, [tenantId, queryClient]);

  useEffect(() => {
    const seen = announced.current;
    const pendingTables = new Set(calls.map((call) => call.tableId));
    for (const call of calls) {
      const stamp = `${call.calledAt}:${call.reason}`;
      if (seen.get(call.tableId) !== stamp) {
        seen.set(call.tableId, stamp);
        toast.warning(waiterCallTitle(call), {
          id: toastId(call.tableId),
          description: call.reason === "BILL"
            ? `Lleva el ticket a la mesa. La pidió a las ${formatShortTime(call.calledAt)}.`
            : `Llamó a las ${formatShortTime(call.calledAt)}.`,
          duration: WAITER_CALL_TOAST_MS,
        });
      }
    }
    // Otro mesero la atendio: el aviso de esta pantalla tambien se cierra.
    for (const tableId of [...seen.keys()]) {
      if (!pendingTables.has(tableId)) {
        seen.delete(tableId);
        toast.dismiss(toastId(tableId));
      }
    }
  }, [calls]);

  const acknowledgeMutation = useMutation({
    mutationFn: (tableId: string) => api.del<void>(endpoints.waiterCalls.acknowledge(tableId)),
    onMutate: async (tableId) => {
      const key = queryKeys.waiterCalls.pending();
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<WaiterCallResponse[]>(key, (current) =>
        (current ?? []).filter((call) => call.tableId !== tableId));
    },
    onError: () => {
      toast.error("No se pudo marcar como atendida. Inténtalo de nuevo.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.waiterCalls.pending() });
    },
  });
  const acknowledge = acknowledgeMutation.mutate;

  const dismiss = useCallback((tableId: string) => acknowledge(tableId), [acknowledge]);

  const value = useMemo(() => ({ calls, connected, dismiss }), [calls, connected, dismiss]);
  return <WaiterCallsContext.Provider value={value}>{children}</WaiterCallsContext.Provider>;
}

export function useWaiterCalls(): WaiterCallsValue {
  return useContext(WaiterCallsContext);
}
