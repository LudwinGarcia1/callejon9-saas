// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";

import { EditProductDialog } from "@/app/(authenticated)/admin/edit-product-dialog";
import { api } from "@/lib/api";
import type { ProductResponse } from "@/lib/types";

vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  api: { put: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const chile: ProductResponse = {
  id: "p-chile",
  name: "Chile relleno",
  description: null,
  price: 80,
  categoryId: null,
  active: true,
  vegetarian: true,
  spicy: false,
};

it("muestra las marcas del menú QR del producto y envía las que el admin deja marcadas", async () => {
  vi.mocked(api.put).mockResolvedValue({ ...chile, vegetarian: false, spicy: true });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EditProductDialog product={chile} categories={[]} onOpenChange={() => {}} />
    </QueryClientProvider>,
  );
  const dialog = within(screen.getByRole("dialog", { name: "Editar producto" }));
  const vegetarian = dialog.getByLabelText("Vegetariano") as HTMLInputElement;
  const spicy = dialog.getByLabelText("Picante") as HTMLInputElement;
  expect(vegetarian.checked).toBe(true);
  expect(spicy.checked).toBe(false);

  fireEvent.click(vegetarian);
  fireEvent.click(spicy);
  fireEvent.click(dialog.getByRole("button", { name: "Guardar cambios" }));

  await waitFor(() => expect(api.put).toHaveBeenCalledWith(
    "/api/v1/products/p-chile",
    expect.objectContaining({ vegetarian: false, spicy: true }),
  ));
});
