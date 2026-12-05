// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReservationsManager } from "@/components/shared/reservations-manager";
import { api } from "@/lib/api";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({
    user: { restaurantName: "Brasa & Humo", role: "ADMIN" },
  }),
}));

describe("ReservationsManager (Reservaciones y Waitlist)", () => {
  let client: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  afterEach(() => {
    cleanup();
    client.clear();
  });

  it("lista reservaciones, asigna mesa y avisa por WhatsApp en 1 clic", async () => {
    const getSpy = vi.spyOn(api, "get").mockImplementation(async (url: string) => {
      if (url.includes("/reservations")) {
        return [
          {
            id: "r1",
            code: "RES-1020",
            entryType: "RESERVATION",
            customerName: "Laura Gómez",
            customerPhone: "525512345678",
            partySize: 4,
            reservedDate: "2026-12-10",
            reservedTime: "20:00",
            status: "PENDING",
            tableId: null,
            tableNumber: null,
            notes: "Cumpleaños",
            createdAt: "2026-12-01T18:00:00Z",
          },
        ];
      }
      return [{ id: "t-5", number: 5, capacity: 4, status: "FREE", waiterId: null, active: true }];
    });
    const patchSpy = vi.spyOn(api, "patch").mockResolvedValue({
      id: "r1",
      code: "RES-1020",
      entryType: "RESERVATION",
      customerName: "Laura Gómez",
      customerPhone: "525512345678",
      partySize: 4,
      reservedDate: "2026-12-10",
      reservedTime: "20:00",
      status: "CONFIRMED",
      tableId: "t-5",
      tableNumber: 5,
      notes: "Cumpleaños",
      createdAt: "2026-12-01T18:00:00Z",
    });
    const openSpy = vi.spyOn(window, "open").mockImplementation(() => null);

    render(
      <QueryClientProvider client={client}>
        <ReservationsManager />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Laura Gómez")).toBeDefined();

    // Asignar Mesa 5
    fireEvent.change(screen.getByLabelText("Asignar mesa a Laura Gómez"), {
      target: { value: "t-5" },
    });
    await waitFor(() =>
      expect(patchSpy).toHaveBeenCalledWith("/api/v1/reservations/r1", { tableId: "t-5" }),
    );

    // Avisar por WhatsApp ("Tu mesa está lista")
    fireEvent.click(screen.getByRole("button", { name: /Tu mesa está lista/i }));
    await waitFor(() =>
      expect(patchSpy).toHaveBeenCalledWith("/api/v1/reservations/r1", { status: "NOTIFIED" }),
    );
    expect(openSpy).toHaveBeenCalledWith(
      expect.stringContaining("https://wa.me/525512345678"),
      "_blank",
      "noopener,noreferrer",
    );

    getSpy.mockRestore();
    patchSpy.mockRestore();
    openSpy.mockRestore();
  });
});
