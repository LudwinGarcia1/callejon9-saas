// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SeasonalThemesSection } from "@/app/(authenticated)/admin/seasonal-themes-section";
import { SeasonalBanner } from "@/components/shared/seasonal-banner";
import { api } from "@/lib/api";
import type { RestaurantSettingsResponse } from "@/lib/types";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  api: { get: vi.fn(), patch: vi.fn() },
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const BASE_SETTINGS: RestaurantSettingsResponse = {
  name: "Casa Terracota",
  slug: "casa-terracota",
  timezone: "America/Mexico_City",
  brandHue: 34,
  brandChroma: 0.13,
  brandHueDark: 45,
  brandChromaDark: 0.14,
  themeMode: "light",
  displayFont: "serif",
  menuLayout: "grid",
  cornerRadius: "organic",
  surfaceMood: "neutral",
  seasonalTheme: null,
};

let client: QueryClient;

beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
});

afterEach(() => {
  cleanup();
  client.clear();
});

describe("Temas Estacionales en 1 Clic", () => {
  it("SeasonalBanner muestra el mensaje festivo cuando hay un tema activo y nada cuando es null", () => {
    const { container, rerender } = render(<SeasonalBanner seasonalTheme={null} />);
    expect(container.firstChild).toBeNull();

    rerender(<SeasonalBanner seasonalTheme="NAVIDAD" />);
    expect(screen.getByRole("region", { name: /Ambiente estacional: Navidad/i })).toBeTruthy();
    expect(screen.getByText(/¡Felices Fiestas!/i)).toBeTruthy();
  });

  it("activa un tema estacional en 1 clic sin modificar la marca guardada y permite restaurar en 1 clic", async () => {
    vi.mocked(api.get).mockResolvedValue(BASE_SETTINGS);
    vi.mocked(api.patch)
      .mockResolvedValueOnce({ ...BASE_SETTINGS, seasonalTheme: "DIA_DE_MUERTOS" })
      .mockResolvedValueOnce({ ...BASE_SETTINGS, seasonalTheme: null });

    render(
      <QueryClientProvider client={client}>
        <SeasonalThemesSection />
      </QueryClientProvider>,
    );

    const muertosBtn = await screen.findByRole("button", { name: /Día de Muertos/i });
    fireEvent.click(muertosBtn);

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("/api/v1/settings", {
        seasonalTheme: "DIA_DE_MUERTOS",
      }),
    );

    const restoreBtn = await screen.findByRole("button", { name: /Restaurar mi tema original/i });
    fireEvent.click(restoreBtn);

    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("/api/v1/settings", {
        seasonalTheme: "NONE",
      }),
    );
  });
});
