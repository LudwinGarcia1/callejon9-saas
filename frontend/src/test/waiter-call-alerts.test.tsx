// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import WaiterLayout from "@/app/(authenticated)/waiter/layout";
import { OFFLINE_NOTICE_DELAY_MS } from "@/app/(authenticated)/waiter/waiter-call-alerts";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { SessionResponse, WaiterCallResponse } from "@/lib/types";

const channel = vi.hoisted(() => ({
  tenantId: null as string | null,
  onEvent: null as null | ((call: WaiterCallResponse) => void),
  onConnectionChange: null as null | ((connected: boolean) => void),
}));
/** Lo que el backend tiene pendiente; cada GET devuelve una copia. */
const server = vi.hoisted(() => ({ calls: [] as WaiterCallResponse[] }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { warning: vi.fn(), dismiss: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/realtime", async (original) => ({
  ...await original<typeof import("@/lib/realtime")>(),
  connectWaiterCallChannel: vi.fn((options: {
    tenantId: string;
    onEvent: (call: WaiterCallResponse) => void;
    onConnectionChange?: (connected: boolean) => void;
  }) => {
    channel.tenantId = options.tenantId;
    channel.onEvent = options.onEvent;
    channel.onConnectionChange = options.onConnectionChange ?? null;
    return () => {};
  }),
}));
vi.mock("@/lib/api", async (original) => ({
  ...await original<typeof import("@/lib/api")>(),
  api: {
    get: vi.fn(async () => [...server.calls]),
    del: vi.fn(async (path: string) => {
      const tableId = path.split("/").pop();
      server.calls = server.calls.filter((call) => call.tableId !== tableId);
    }),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
  },
}));

const session = { userId: "u1", fullName: "Mesero", role: "WAITER", tenantId: "t1", slug: "pruebas",
  restaurantName: "Pruebas", timezone: "America/Mexico_City" } satisfies SessionResponse;
let client: QueryClient;

beforeEach(() => {
  vi.clearAllMocks();
  channel.tenantId = null;
  channel.onEvent = null;
  channel.onConnectionChange = null;
  server.calls = [];
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(queryKeys.session.me(), session);
});
afterEach(() => {
  cleanup();
  client.clear();
  vi.useRealTimers();
});

function mount() {
  render(<QueryClientProvider client={client}><WaiterLayout><p>Mesas</p></WaiterLayout></QueryClientProvider>);
}

/** Simula la siguiente consulta periodica. */
async function poll() {
  await act(async () => { await client.invalidateQueries({ queryKey: queryKeys.waiterCalls.pending() }); });
}

const call = (
  tableId: string,
  tableNumber: number,
  calledAt = "2026-11-28T20:00:00Z",
  reason: WaiterCallResponse["reason"] = "WAITER",
): WaiterCallResponse => ({ tableId, tableNumber, calledAt, reason });

it("listens on the waiter calls of the restaurant of the session", () => {
  mount();
  expect(channel.tenantId).toBe("t1");
  expect(screen.getByText("Mesas")).toBeTruthy();
});

it("shows a notification and keeps the table in the strip until it is attended", async () => {
  mount();
  server.calls = [call("m7", 7)];
  await act(async () => channel.onEvent?.(call("m7", 7)));

  expect(await screen.findByText("Mesa 7")).toBeTruthy();
  expect(toast.warning).toHaveBeenCalledWith("Mesa 7 llama al mesero", expect.objectContaining({ id: "waiter-call-m7" }));

  fireEvent.click(screen.getByRole("button", { name: "Marcar como atendida la mesa 7" }));
  await waitFor(() => expect(screen.queryByText("Mesa 7")).toBeNull());
  expect(api.del).toHaveBeenCalledWith("/api/v1/waiter-calls/m7");
  expect(toast.dismiss).toHaveBeenCalledWith("waiter-call-m7");
});

it("shows the calls made while the screen was closed, from the backend", async () => {
  server.calls = [call("m4", 4)];
  mount();

  expect(await screen.findByText("Mesa 4")).toBeTruthy();
  expect(toast.warning).toHaveBeenCalledWith("Mesa 4 llama al mesero", expect.objectContaining({ id: "waiter-call-m4" }));
});

it("announces each call once, even when it arrives by the channel and by polling", async () => {
  mount();
  server.calls = [call("m7", 7)];
  await act(async () => channel.onEvent?.(call("m7", 7)));
  await screen.findByText("Mesa 7");
  await poll();

  expect(vi.mocked(toast.warning)).toHaveBeenCalledTimes(1);
});

it("removes the call another waiter attended and closes its notification", async () => {
  server.calls = [call("m2", 2)];
  mount();
  await screen.findByText("Mesa 2");

  server.calls = [];
  await poll();

  await waitFor(() => expect(screen.queryByText("Mesa 2")).toBeNull());
  expect(toast.dismiss).toHaveBeenCalledWith("waiter-call-m2");
});

it("lists one entry per table, the latest call first", async () => {
  mount();
  await screen.findByText("Mesas");
  await act(async () => channel.onEvent?.(call("m7", 7, "2026-11-28T20:00:00Z")));
  await act(async () => channel.onEvent?.(call("m3", 3, "2026-11-28T20:01:00Z")));
  await act(async () => channel.onEvent?.(call("m7", 7, "2026-11-28T20:02:00Z")));

  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
  const entries = screen.getAllByRole("listitem").map((entry) => entry.textContent);
  expect(entries[0]).toContain("Mesa 7");
  expect(entries[1]).toContain("Mesa 3");
});

it("tells the waiter when the realtime channel does not connect, and hides it once connected", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  mount();
  expect(screen.queryByText(/Sin conexión en tiempo real/)).toBeNull();

  await act(async () => { vi.advanceTimersByTime(OFFLINE_NOTICE_DELAY_MS); });
  expect(screen.getByText(/Sin conexión en tiempo real/)).toBeTruthy();

  await act(async () => channel.onConnectionChange?.(true));
  expect(screen.queryByText(/Sin conexión en tiempo real/)).toBeNull();
});

it("keeps the call and says so when marking it attended fails", async () => {
  server.calls = [call("m9", 9)];
  vi.mocked(api.del).mockRejectedValueOnce(new Error("red"));
  mount();
  await screen.findByText("Mesa 9");

  fireEvent.click(screen.getByRole("button", { name: "Marcar como atendida la mesa 9" }));

  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("No se pudo marcar como atendida. Inténtalo de nuevo."));
  expect(await screen.findByText("Mesa 9")).toBeTruthy();
});

it("tells the waiter which table asks for the bill", async () => {
  server.calls = [call("m8", 8, "2026-11-28T20:00:00Z", "BILL")];
  mount();

  expect(await screen.findByText("Mesa 8")).toBeTruthy();
  expect(screen.getByText(/pide la cuenta/)).toBeTruthy();
  expect(toast.warning).toHaveBeenCalledWith("Mesa 8 pide la cuenta", expect.objectContaining({ id: "waiter-call-m8" }));
});

it("announces again when a table that called the waiter now asks for the bill", async () => {
  server.calls = [call("m3", 3)];
  mount();
  await screen.findByText("Mesa 3");

  server.calls = [call("m3", 3, "2026-11-28T20:00:00Z", "BILL")];
  await act(async () => channel.onEvent?.(call("m3", 3, "2026-11-28T20:00:00Z", "BILL")));

  await waitFor(() => expect(toast.warning).toHaveBeenCalledWith("Mesa 3 pide la cuenta", expect.anything()));
  expect(toast.warning).toHaveBeenCalledTimes(2);
});
