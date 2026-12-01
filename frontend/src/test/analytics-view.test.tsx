// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnalyticsView } from "@/app/(authenticated)/analytics/analytics-view";
import { api } from "@/lib/api";
import type { AnalyticsResponse } from "@/lib/types";

afterEach(cleanup);

vi.mock("@/app/(authenticated)/analytics/analytics.module.css", () => ({
  default: { scope: "analytics-scope" },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

const MOCK_ANALYTICS: AnalyticsResponse = {
  pareto: [
    { productName: "Tacos al Pastor", revenue: 3200, revenueShare: 64, cumulativeShare: 64 },
    { productName: "Agua de Horchata", revenue: 1000, revenueShare: 20, cumulativeShare: 84 },
    { productName: "Flan Napolitano", revenue: 800, revenueShare: 16, cumulativeShare: 100 },
  ],
  salesByDay: [
    { day: "2026-11-24", total: 1200, count: 6 },
    { day: "2026-11-25", total: 1800, count: 9 },
    { day: "2026-11-26", total: 2000, count: 10 },
  ],
  paymentMix: [
    { method: "CARD", count: 15, total: 3100, share: 62 },
    { method: "CASH", count: 10, total: 1900, share: 38 },
  ],
  topProducts: [
    { productName: "Tacos al Pastor", quantity: 40, revenue: 3200 },
    { productName: "Agua de Horchata", quantity: 25, revenue: 1000 },
  ],
  summary: {
    totalRevenue: 5000,
    previousRevenue: 4000,
    revenueChangePercent: 25.0,
    totalTips: 450,
    salesCount: 25,
    previousSalesCount: 20,
    salesCountChangePercent: 25.0,
    averageTicket: 200,
    previousAverageTicket: 200,
    averageTicketChangePercent: 0,
    totalUnitsSold: 75,
  },
  salesByHour: Array.from({ length: 24 }, (_, hour) => ({
    hour,
    total: hour === 20 ? 2200 : hour === 14 ? 1500 : 0,
    count: hour === 20 ? 11 : hour === 14 ? 7 : 0,
  })),
  categoryBreakdown: [
    { categoryName: "Antojitos", units: 40, revenue: 3200, share: 64 },
    { categoryName: "Bebidas", units: 25, revenue: 1000, share: 20 },
    { categoryName: "Postres", units: 10, revenue: 800, share: 16 },
  ],
};

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("AnalyticsView (Centro de Analítica Ejecutiva)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renderiza los 4 KPIs ejecutivos, comparativa porcentual, insights, horas pico y podio", async () => {
    const getSpy = vi.spyOn(api, "get").mockResolvedValue(MOCK_ANALYTICS);

    renderWithQuery(<AnalyticsView />);

    await waitFor(() => {
      expect(screen.getByText("Ingresos totales")).toBeDefined();
      expect(screen.getByText("Ticket promedio")).toBeDefined();
      expect(screen.getByText("Cuentas cerradas")).toBeDefined();
      expect(screen.getByText("Producto líder")).toBeDefined();
    });

    // Variacion porcentual vs periodo anterior
    expect(screen.getAllByText("+25.0%").length).toBeGreaterThan(0);

    // Insights automaticos
    expect(screen.getByText("Inteligencia del periodo")).toBeDefined();
    expect(screen.getByText(/Pico entre 20:00 y 21:00/i)).toBeDefined();

    // Podio Top 5
    expect(screen.getAllByText("Tacos al Pastor").length).toBeGreaterThan(0);

    // Botones de periodos rapidos y exportar CSV
    expect(screen.getByRole("button", { name: "Hoy" })).toBeDefined();
    expect(screen.getByRole("button", { name: "30 días" })).toBeDefined();
    expect(screen.getByRole("button", { name: /exportar csv/i })).toBeDefined();

    getSpy.mockRestore();
  });

  it("permite cambiar el periodo con los presets rápidos (ej. 30 días)", async () => {
    const getSpy = vi.spyOn(api, "get").mockResolvedValue(MOCK_ANALYTICS);

    renderWithQuery(<AnalyticsView />);

    await waitFor(() => {
      expect(screen.getByText("Ingresos totales")).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: "30 días" }));

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(
        "/api/v1/analytics",
        expect.objectContaining({
          from: "2026-10-28",
          to: "2026-11-26",
        }),
      );
    });

    getSpy.mockRestore();
  });
});
