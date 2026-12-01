// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BrandIdentitySection } from "@/app/(authenticated)/admin/brand-identity-section";
import { api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { RestaurantSettingsResponse } from "@/lib/types";

const effects = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: effects }));
vi.mock("@/lib/api", async (original) => ({
  ...await original<typeof import("@/lib/api")>(),
  api: { get: vi.fn(), patch: vi.fn() },
}));

let client: QueryClient;
function mount(settings: RestaurantSettingsResponse) {
  client.setQueryData(queryKeys.settings.detail(), settings);
  vi.mocked(api.get).mockResolvedValue(settings);
  render(
    <QueryClientProvider client={client}>
      <BrandIdentitySection />
    </QueryClientProvider>,
  );
}

const mockSettings: RestaurantSettingsResponse = {
  name: "Asador Real",
  slug: "asador-real",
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
  slogan: "Cortes de leña",
  logoUrl: null,
  bannerUrl: null,
  ticketFooterMessage: null,
  wifiSsid: null,
  wifiPassword: null,
  taxId: null,
  promoBannerText: null,
  instagramHandle: null,
  whatsappNumber: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } },
  });
});

afterEach(() => {
  cleanup();
  client.clear();
});

describe("Personalizador de Identidad de Marca (CAL-180)", () => {
  it("muestra la configuración inicial y tiene el botón de guardar deshabilitado sin cambios", () => {
    mount(mockSettings);
    expect(screen.getByText("Identidad y Estética del Restaurante")).toBeTruthy();
    expect(screen.getByText(/Hue: 34°/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar identidad de marca" })).toHaveProperty("disabled", true);
  });

  it("permite cambiar el arquetipo de layout, radio y atmósfera de fondo", async () => {
    vi.mocked(api.patch).mockResolvedValue({
      ...mockSettings,
      menuLayout: "editorial",
      cornerRadius: "sharp",
      surfaceMood: "obsidian",
    });

    mount(mockSettings);

    const editorialLayout = screen.getByRole("button", { name: /Editorial Gourmet/ });
    fireEvent.click(editorialLayout);

    const sharpRadius = screen.getByRole("button", { name: /Vanguardista/ });
    fireEvent.click(sharpRadius);

    const obsidianMood = screen.getByRole("button", { name: /Obsidiana Nocturna/ });
    fireEvent.click(obsidianMood);

    const saveButton = screen.getByRole("button", { name: "Guardar identidad de marca" });
    expect(saveButton).toHaveProperty("disabled", false);

    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({
          menuLayout: "editorial",
          cornerRadius: "sharp",
          surfaceMood: "obsidian",
        }),
      );
    });
  });

  it("al seleccionar un preset actualiza el borrador y permite guardar", async () => {
    vi.mocked(api.patch).mockResolvedValue({
      ...mockSettings,
      brandHue: 152,
      displayFont: "grotesk",
    });

    mount(mockSettings);

    const bistroPreset = screen.getByRole("button", { name: /Bistro & Botánico/ });
    fireEvent.click(bistroPreset);

    expect(effects.info).toHaveBeenCalledWith(expect.stringContaining("Preset aplicado"));
    expect(screen.getByText(/Hue: 152°/)).toBeTruthy();

    const saveButton = screen.getByRole("button", { name: "Guardar identidad de marca" });
    expect(saveButton).toHaveProperty("disabled", false);

    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/api/v1/settings",
        expect.objectContaining({
          brandHue: 152,
          displayFont: "grotesk",
        }),
      );
    });

    await waitFor(() => {
      expect(effects.success).toHaveBeenCalledWith("Identidad y estética de marca actualizada.");
    });
  });

  it("permite descartar cambios y restaurar los valores guardados", () => {
    mount(mockSettings);

    const slider = screen.getByLabelText(/Tono del color de marca/);
    fireEvent.change(slider, { target: { value: "220" } });

    expect(screen.getByText(/Hue: 220°/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar identidad de marca" })).toHaveProperty("disabled", false);

    const resetButton = screen.getByRole("button", { name: /Descartar cambios/ });
    fireEvent.click(resetButton);

    expect(screen.getByText(/Hue: 34°/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Guardar identidad de marca" })).toHaveProperty("disabled", true);
  });
});
