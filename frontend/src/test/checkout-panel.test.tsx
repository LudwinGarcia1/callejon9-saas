// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CheckoutPanel } from "@/app/(authenticated)/cashier/checkout-panel";
import { api, ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { OrderResponse, TicketResponse } from "@/lib/types";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/api", async (original) => ({ ...await original<typeof import("@/lib/api")>(), api: { get: vi.fn(), post: vi.fn() } }));
let client: QueryClient;
const order: OrderResponse = { id: "o1", folio: "O-1", tableId: null, waiterId: null, guestCount: 2,
  status: "READY", total: 500, openedAt: "2026-10-08T12:00:00Z", sentToKitchenAt: null, closedAt: null, items: [] };
beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  client.setQueryData(queryKeys.orders.detail("o1"), order);
  vi.mocked(api.get).mockResolvedValue(order);
});
afterEach(() => { cleanup(); client.clear(); });
function mount() { render(<QueryClientProvider client={client}><CheckoutPanel orderId="o1" /></QueryClientProvider>); }

it("submits mixed payments once, locks inputs and renders the authoritative ticket", async () => {
  let resolve!: (ticket: TicketResponse) => void;
  vi.mocked(api.post).mockReturnValue(new Promise<TicketResponse>((done) => { resolve = done; }));
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Dividir en partes iguales" }));
  fireEvent.change(screen.getByLabelText("Monto recibido 1"), { target: { value: "300" } });
  fireEvent.change(screen.getByLabelText("Monto recibido 2"), { target: { value: "200" } });
  fireEvent.change(screen.getByLabelText("Método 2"), { target: { value: "CARD" } });
  const charge = screen.getByRole("button", { name: "Confirmar cobro" });
  fireEvent.click(charge); fireEvent.click(charge);
  await screen.findByRole("button", { name: "Cobrando…" });
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1));
  expect(api.post).toHaveBeenCalledWith("/api/v1/orders/o1/checkout", { tipPercent: 0, payments: [{ method: "CASH", amount: 300 }, { method: "CARD", amount: 200 }] });
  expect((screen.getByLabelText("Monto recibido 1") as HTMLInputElement).closest("fieldset")?.disabled).toBe(true);
  const ticket: TicketResponse = { id: "t1", saleId: "s1", orderId: "o1", folio: "TCK-1", items: [], subtotal: 500,
    total: 500, tip: 0, tipPercent: 0, paymentMethod: "MIXED", closedAt: "2026-10-08T12:00:00Z", change: 0,
    payments: [{ method: "CASH", amount: 300, receivedAmount: 300, change: 0 }, { method: "CARD", amount: 200, receivedAmount: 200, change: 0 }] };
  await act(async () => resolve(ticket));
  await screen.findByText("TCK-1");
  expect(screen.getByText("Cambio")).toBeDefined();
  expect(screen.queryByRole("button", { name: "Confirmar cobro" })).toBeNull();
});
it("keeps an insufficient or noncash-overpaid account disabled", () => {
  mount(); fireEvent.click(screen.getByRole("button", { name: "Pago único exacto" }));
  fireEvent.change(screen.getByLabelText("Monto recibido 1"), { target: { value: "400" } });
  expect((screen.getByRole("button", { name: "Confirmar cobro" }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Monto recibido 1"), { target: { value: "600" } });
  expect((screen.getByRole("button", { name: "Confirmar cobro" }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent.change(screen.getByLabelText("Método 1"), { target: { value: "CARD" } });
  expect((screen.getByRole("button", { name: "Confirmar cobro" }) as HTMLButtonElement).disabled).toBe(true);
  expect(api.post).not.toHaveBeenCalled();
});
it("preserves editable payments and displays the server error on rejection", async () => {
  vi.mocked(api.post).mockRejectedValue(new ApiError({ detail: "El monto cambió" }, 422));
  mount(); fireEvent.click(screen.getByRole("button", { name: "Pago único exacto" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cobro" }));
  await screen.findByText("El monto cambió");
  expect((screen.getByLabelText("Monto recibido 1") as HTMLInputElement).value).toBe("500");
  expect((screen.getByRole("button", { name: "Confirmar cobro" }) as HTMLButtonElement).disabled).toBe(false);
});

it("allows split by item mode and posts selected quantities to /checkout-items", async () => {
  const itemizedOrder: OrderResponse = {
    ...order,
    total: 360,
    items: [
      {
        id: "oi-tacos",
        productId: "p-1",
        productName: "Tacos al Pastor",
        unitPrice: 120,
        quantity: 2,
        paidQuantity: 0,
        kitchenStatus: "READY",
        notes: null,
        modifiers: [{ groupName: "Salsa", optionName: "Habanero", priceDelta: 0 }],
      },
      {
        id: "oi-bebida",
        productId: "p-2",
        productName: "Margarita",
        unitPrice: 120,
        quantity: 1,
        paidQuantity: 0,
        kitchenStatus: "READY",
        notes: null,
      },
    ],
  };
  client.setQueryData(queryKeys.orders.detail("o1"), itemizedOrder);
  vi.mocked(api.get).mockResolvedValue(itemizedOrder);

  const partialTicket: TicketResponse = {
    id: "t-split",
    saleId: "s-split",
    orderId: "o1",
    folio: "TCK-SPLIT-1",
    items: [{ productId: "p-1", productName: "Tacos al Pastor (Habanero)", unitPrice: 120, quantity: 1, subtotal: 120 }],
    subtotal: 120,
    total: 120,
    tip: 0,
    tipPercent: 0,
    paymentMethod: "CASH",
    closedAt: "2026-10-08T12:05:00Z",
    change: 0,
    payments: [{ method: "CASH", amount: 120, receivedAmount: 120, change: 0 }],
  };
  vi.mocked(api.post).mockResolvedValue(partialTicket);

  mount();

  // Mostrar modificadores en el desglose
  expect(screen.getByText(/Habanero/)).toBeDefined();

  // Cambiar a modo "Cobrar por platillo"
  fireEvent.click(screen.getByRole("button", { name: /Cobrar por platillo/i }));
  fireEvent.click(screen.getByRole("button", { name: "Seleccionar 1 Tacos al Pastor" }));
  fireEvent.click(screen.getByRole("button", { name: "Pago único exacto" }));
  fireEvent.click(screen.getByRole("button", { name: /Cobrar platillos elegidos/i }));

  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith("/api/v1/orders/o1/checkout-items", {
      items: [{ orderItemId: "oi-tacos", quantity: 1 }],
      tipPercent: 0,
      payments: [{ method: "CASH", amount: 120 }],
    }),
  );
  await screen.findByText("TCK-SPLIT-1");
});

it("applies a valid coupon and sends couponCode + loyaltyPhone in checkout", async () => {
  vi.mocked(api.post).mockImplementation(async (url) => {
    if (url === "/api/v1/marketing/coupons/validate") {
      return {
        valid: true,
        code: "BIENVENIDO15",
        description: "15% OFF",
        discountType: "PERCENT",
        discountValue: 15,
        discountAmount: 75,
        finalSubtotal: 425,
        message: "Cupón aplicado: -$75.00",
      };
    }
    return {
      id: "t-cp",
      saleId: "s-cp",
      orderId: "o1",
      folio: "TCK-CP-1",
      items: [],
      subtotal: 500,
      couponCode: "BIENVENIDO15",
      discountAmount: 75,
      tip: 0,
      tipPercent: 0,
      total: 425,
      paymentMethod: "CASH",
      closedAt: "2026-10-08T12:10:00Z",
      change: 0,
      payments: [{ method: "CASH", amount: 425, receivedAmount: 425, change: 0 }],
    } satisfies TicketResponse;
  });

  mount();
  fireEvent.change(screen.getByLabelText("Código de cupón"), { target: { value: "BIENVENIDO15" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));

  await screen.findByText("Cupón BIENVENIDO15");

  fireEvent.change(screen.getByLabelText("Teléfono de lealtad"), { target: { value: "5512345678" } });
  fireEvent.click(screen.getByRole("button", { name: "Pago único exacto" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cobro" }));

  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith("/api/v1/orders/o1/checkout", {
      tipPercent: 0,
      payments: [{ method: "CASH", amount: 425 }],
      couponCode: "BIENVENIDO15",
      loyaltyPhone: "5512345678",
    }),
  );
  await screen.findByText("TCK-CP-1");
});
