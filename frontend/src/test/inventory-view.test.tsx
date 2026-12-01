// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { InventoryView } from "@/app/(authenticated)/inventory/inventory-view";
import { api } from "@/lib/api";
import type { InventoryItemResponse } from "@/lib/types";

afterEach(cleanup);

vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({
    user: {
      userId: "u-admin-1",
      fullName: "Admin Demo",
      role: "ADMIN",
      tenantId: "t-1",
      slug: "mispapas",
      restaurantName: "Papas",
      timezone: "America/Mexico_City",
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

const MOCK_ITEMS: InventoryItemResponse[] = [
  {
    id: "inv-1",
    name: "Carne Arrachera",
    unit: "kg",
    stock: 20,
    minStock: 5,
    unitCost: 240,
    active: true,
    level: "OK",
  },
  {
    id: "inv-2",
    name: "Tomate Saladet",
    unit: "kg",
    stock: 1,
    minStock: 5,
    unitCost: 30,
    active: true,
    level: "LOW",
  },
  {
    id: "inv-3",
    name: "Aceite Vegetal",
    unit: "litro",
    stock: -1,
    minStock: 4,
    unitCost: 50,
    active: true,
    level: "NEGATIVE",
  },
];

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("InventoryView (Control de Inventario)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("muestra KPIs ejecutivos, banner de resurtido urgente y permite filtrar por busqueda o alerta", async () => {
    const getSpy = vi.spyOn(api, "get").mockResolvedValue(MOCK_ITEMS);

    renderWithQuery(<InventoryView />);

    await waitFor(() => {
      expect(screen.getByText("Control de Inventario")).toBeDefined();
      expect(screen.getByText("Valor del inventario")).toBeDefined();
      expect(screen.getByText("Lista rápida de resurtido")).toBeDefined();
    });

    // Mayor capital en bodega debe ser Carne Arrachera (20 * 240 = $4,800)
    expect(screen.getAllByText("Carne Arrachera").length).toBeGreaterThan(0);

    // Filtrar por alerta
    fireEvent.click(screen.getByRole("button", { name: /en alerta \(2\)/i }));
    expect(screen.getAllByText("Tomate Saladet").length).toBeGreaterThan(0);

    // Buscador por texto
    const searchInput = screen.getByLabelText("Buscar insumo");
    fireEvent.change(searchInput, { target: { value: "Aceite" } });
    expect(screen.getAllByText("Aceite Vegetal").length).toBeGreaterThan(0);

    getSpy.mockRestore();
  });

  it("abre el dialogo de movimiento al pulsar Reabastecer y muestra el stock estimado en vivo", async () => {
    const getSpy = vi.spyOn(api, "get").mockResolvedValue(MOCK_ITEMS);

    renderWithQuery(<InventoryView />);

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /reabastecer/i }).length).toBeGreaterThan(0);
    });

    // Clic en Reabastecer del primer insumo urgente (Aceite Vegetal: -1 litro)
    fireEvent.click(screen.getAllByRole("button", { name: /reabastecer/i })[0]);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Registrar movimiento" })).toBeDefined();
    });

    // Seleccionar chip rapido +10 litro -> stock estimado pasa de -1 a 9
    fireEvent.click(screen.getByRole("button", { name: /\+10 litro/i }));
    expect(screen.getByText("9 litro")).toBeDefined();

    getSpy.mockRestore();
  });
});
