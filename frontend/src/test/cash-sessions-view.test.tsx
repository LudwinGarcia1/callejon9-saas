// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CashSessionsView } from "@/app/(authenticated)/cash-sessions/cash-sessions-view";
import { api } from "@/lib/api";
import type { CashSessionListResponse, CashSessionResponse } from "@/lib/types";

afterEach(cleanup);

vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({
    user: {
      userId: "u-cashier-1",
      fullName: "Valeria Cajera",
      role: "CASHIER",
      tenantId: "t-1",
      slug: "mispapas",
      restaurantName: "Papas",
      slogan: "Las mejores papas",
    },
    isLoading: false,
    logout: vi.fn(),
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

const OPEN_SESSION_DETAIL: CashSessionResponse = {
  id: "sess-1",
  cashierId: "u-cashier-1",
  cashierName: "Valeria Cajera",
  openingFund: 500,
  openedAt: "2026-11-30T15:00:00Z",
  closedAt: null,
  closedBy: null,
  expectedCash: 1650,
  countedCash: null,
  difference: null,
  closureReason: null,
  paymentSummary: [
    { method: "CASH", paymentCount: 6, appliedAmount: 1200, receivedAmount: 1300, changeAmount: 100 },
    { method: "CARD", paymentCount: 4, appliedAmount: 900, receivedAmount: 900, changeAmount: 0 },
  ],
  movements: [
    {
      id: "mov-1",
      type: "DEPOSIT",
      amount: 150,
      reason: "Cambio de billetes",
      recordedBy: "u-cashier-1",
      createdAt: "2026-11-30T16:10:00Z",
    },
    {
      id: "mov-2",
      type: "WITHDRAWAL",
      amount: 200,
      reason: "Pago a proveedor de hielo",
      recordedBy: "u-cashier-1",
      createdAt: "2026-11-30T17:25:00Z",
    },
  ],
};

const LIST_RESPONSE: CashSessionListResponse = {
  sessions: [
    {
      id: "sess-1",
      cashierId: "u-cashier-1",
      cashierName: "Valeria Cajera",
      openingFund: 500,
      openedAt: "2026-11-30T15:00:00Z",
      closedAt: null,
      expectedCash: 1650,
      countedCash: null,
      difference: null,
      closureReason: null,
    },
    {
      id: "sess-0",
      cashierId: "u-cashier-2",
      cashierName: "Carlos Turno Anterior",
      openingFund: 500,
      openedAt: "2026-11-29T14:00:00Z",
      closedAt: "2026-11-29T22:00:00Z",
      expectedCash: 2100,
      countedCash: 2100,
      difference: 0,
      closureReason: null,
    },
  ],
};

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("CashSessionsView (Turnos y Arqueo de Caja)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("muestra KPIs del turno abierto, desglose del cajon, metodos de pago y bitacora", async () => {
    const getSpy = vi.spyOn(api, "get").mockImplementation(async (path: string) => {
      if (path.endsWith("/cash-sessions")) return LIST_RESPONSE;
      return OPEN_SESSION_DETAIL;
    });

    renderWithQuery(<CashSessionsView />);

    await waitFor(() => {
      expect(screen.getByText("Turnos y Arqueo de Caja")).toBeDefined();
      expect(screen.getByText("Efectivo esperado")).toBeDefined();
      expect(screen.getByText("Desglose del efectivo esperado en cajón")).toBeDefined();
    });

    // Metodos de pago y bitacora
    expect(screen.getByText("Efectivo")).toBeDefined();
    expect(screen.getByText("Tarjeta")).toBeDefined();
    expect(screen.getByText(/Pago a proveedor de hielo/i)).toBeDefined();
    expect(screen.getAllByText(/Cambio de billetes/i).length).toBeGreaterThan(0);

    getSpy.mockRestore();
  });

  it("calcula el efectivo contado con la calculadora MXN y muestra vista previa de cuadre en vivo", async () => {
    const getSpy = vi.spyOn(api, "get").mockImplementation(async (path: string) => {
      if (path.endsWith("/cash-sessions")) return LIST_RESPONSE;
      return OPEN_SESSION_DETAIL;
    });

    renderWithQuery(<CashSessionsView />);

    await waitFor(() => {
      expect(screen.getByLabelText("Efectivo contado")).toBeDefined();
    });

    // Abrir calculadora de denominaciones MXN
    fireEvent.click(screen.getByRole("button", { name: /conteo por billetes y monedas/i }));

    // Sumar 3 billetes de $500 (= $1,500 -> faltante de -$150 vs $1,650 esperado)
    const input500 = screen.getByLabelText("Cantidad de $500");
    fireEvent.change(input500, { target: { value: "3" } });

    expect((screen.getByLabelText("Efectivo contado") as HTMLInputElement).value).toBe("1500.00");
    expect(screen.getByText(/Faltante detectado/i)).toBeDefined();

    // Boton igualar a esperado -> Cuadre exacto
    fireEvent.click(screen.getByRole("button", { name: /igualar a esperado/i }));
    expect((screen.getByLabelText("Efectivo contado") as HTMLInputElement).value).toBe("1650.00");
    expect(screen.getByText(/Cuadre exacto/i)).toBeDefined();

    getSpy.mockRestore();
  });

  it("permite filtrar el historial entre Todos, Abiertos y Cerrados", async () => {
    const getSpy = vi.spyOn(api, "get").mockImplementation(async (path: string) => {
      if (path.endsWith("/cash-sessions")) return LIST_RESPONSE;
      return OPEN_SESSION_DETAIL;
    });

    renderWithQuery(<CashSessionsView />);

    await waitFor(() => {
      expect(screen.getByText("Carlos Turno Anterior")).toBeDefined();
    });

    // Filtrar solo abiertos
    fireEvent.click(screen.getByRole("button", { name: "Abiertos" }));
    expect(screen.queryByText("Carlos Turno Anterior")).toBeNull();

    // Filtrar solo cerrados
    fireEvent.click(screen.getByRole("button", { name: "Cerrados" }));
    expect(screen.getByText("Carlos Turno Anterior")).toBeDefined();

    getSpy.mockRestore();
  });
});
