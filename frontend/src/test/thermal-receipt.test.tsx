// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ThermalReceiptDialog } from "@/components/shared/thermal-receipt";
import type { TicketResponse } from "@/lib/types";

afterEach(cleanup);

vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({
    user: {
      userId: "u1",
      fullName: "Admin Demo",
      role: "ADMIN",
      tenantId: "tenant-demo",
      slug: "tacos-demo",
      restaurantName: "Taquería El Pastor",
      slogan: "Sabor tradicional al pastor",
      logoUrl: "https://example.com/logo.png",
      taxId: "TPA990101XYZ",
      ticketFooterMessage: "¡Gracias por visitarnos, vuelve pronto!",
      wifiSsid: "Taqueria_WiFi",
      wifiPassword: "tacosricos123",
      googleReviewsUrl: "https://g.page/r/taqueria-el-pastor/review",
      currencyCode: "MXN",
    },
    isLoading: false,
    logout: vi.fn(),
  }),
}));

describe("ThermalReceiptDialog", () => {
  const mockTicket: TicketResponse = {
    id: "tck-1",
    saleId: "sale-1",
    orderId: "ord-1",
    folio: "TCK-00123",
    closedAt: "2026-11-30T20:00:00Z",
    subtotal: 180,
    tip: 20,
    tipPercent: 10,
    total: 200,
    paymentMethod: "CASH",
    change: 50,
    items: [
      {
        productId: "p-1",
        productName: "Tacos de Pastor (Orden 5)",
        unitPrice: 90,
        quantity: 2,
        subtotal: 180,
      },
    ],
    payments: [
      {
        method: "CASH",
        amount: 200,
        receivedAmount: 250,
        change: 50,
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renderiza datos de identidad, RFC, Wi-Fi y mensaje de despedida configurados", () => {
    const handleClose = vi.fn();
    render(<ThermalReceiptDialog ticket={mockTicket} isOpen={true} onClose={handleClose} />);

    // Restaurante y Slogan
    expect(screen.getByText("Taquería El Pastor")).toBeDefined();
    expect(screen.getByText(/Sabor tradicional al pastor/i)).toBeDefined();

    // RFC Fiscal
    expect(screen.getByText(/RFC: TPA990101XYZ/i)).toBeDefined();

    // Folio y partidas
    expect(screen.getByText("TCK-00123")).toBeDefined();
    expect(screen.getByText(/2x Tacos de Pastor/i)).toBeDefined();
    expect(screen.getByText(/200.00 MXN/i)).toBeDefined();

    // Credenciales Wi-Fi
    expect(screen.getByText(/Taqueria_WiFi/i)).toBeDefined();
    expect(screen.getByText(/tacosricos123/i)).toBeDefined();

    // Mensaje personalizado de despedida y bloque de QR de Reseñas en Google
    expect(screen.getByText(/¡Gracias por visitarnos, vuelve pronto!/i)).toBeDefined();
    expect(screen.getByTestId("thermal-google-reviews-qr")).toBeDefined();
    expect(screen.getByText(/¡CALIFÍCANOS EN GOOGLE!/i)).toBeDefined();
  });

  it("invoca window.print() al hacer click en Imprimir", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<ThermalReceiptDialog ticket={mockTicket} isOpen={true} onClose={vi.fn()} />);

    const printBtn = screen.getByRole("button", { name: /imprimir \(80mm\)/i });
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalled();
    printSpy.mockRestore();
  });
});
