// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

import { RestaurantTablesView } from "@/app/m/[slug]/restaurant-tables-view";
import { ApiError, api } from "@/lib/api";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  api: { get: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function mount(slug = "los-taquitos") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RestaurantTablesView slug={slug} />
    </QueryClientProvider>,
  );
}

it("muestra el nombre real y solo las mesas activas del restaurante", async () => {
  vi.mocked(api.get).mockResolvedValue({ restaurantName: "Los Taquitos de Don Beto", slug: "los-taquitos", tableNumbers: [1, 2, 5, 14] });
  mount();

  expect(await screen.findByRole("heading", { name: "Los Taquitos de Don Beto" })).toBeTruthy();
  expect(api.get).toHaveBeenCalledWith("/api/v1/public/los-taquitos/tables");
  const links = screen.getAllByRole("link");
  expect(links.map((link) => link.getAttribute("href"))).toEqual([
    "/m/los-taquitos/1",
    "/m/los-taquitos/2",
    "/m/los-taquitos/5",
    "/m/los-taquitos/14",
  ]);
  expect(screen.queryByRole("link", { name: "Mesa 3" })).toBeNull();
});

it("dice que el restaurante no tiene mesas en lugar de inventarlas", async () => {
  vi.mocked(api.get).mockResolvedValue({ restaurantName: "Nuevo", slug: "nuevo", tableNumbers: [] });
  mount("nuevo");

  expect(await screen.findByText(/todavía no tiene mesas disponibles/)).toBeTruthy();
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});

it("avisa cuando el restaurante del enlace no existe", async () => {
  vi.mocked(api.get).mockRejectedValue(new ApiError({ detail: "El restaurante 'x' no existe." }, 404));
  mount("x");

  expect(await screen.findByText(/Este restaurante no existe/)).toBeTruthy();
});

it("permite reintentar si no hay conexión", async () => {
  vi.mocked(api.get)
    .mockRejectedValueOnce(new Error("sin red"))
    .mockResolvedValueOnce({ restaurantName: "Los Taquitos", slug: "los-taquitos", tableNumbers: [3] });
  mount();

  fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));

  expect(await screen.findByRole("link", { name: "Mesa 3" })).toBeTruthy();
});
