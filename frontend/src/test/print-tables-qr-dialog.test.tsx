// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { PrintTablesQrDialog } from "../app/(authenticated)/admin/print-tables-qr-dialog";
import type { TableResponse } from "@/lib/types";

afterEach(cleanup);

vi.mock("@/hooks/use-session", () => ({
  useSession: () => ({
    user: {
      userId: "u1",
      fullName: "Admin Demo",
      role: "ADMIN",
      tenantId: "tenant-demo",
      slug: "tacos-demo",
      restaurantName: "Tacos el Rey",
      wifiSsid: "TacosElRey_Invitados",
      wifiPassword: "tacosdeliciosos",
    },
    isLoading: false,
    logout: vi.fn(),
  }),
}));

vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,mockqrdata"),
  },
}));

describe("PrintTablesQrDialog", () => {
  const mockTables: TableResponse[] = [
    { id: "1", number: 1, capacity: 4, status: "FREE", waiterId: null, active: true },
    { id: "2", number: 2, capacity: 2, status: "FREE", waiterId: null, active: true },
    { id: "3", number: 3, capacity: 6, status: "FREE", waiterId: null, active: false },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renderiza el botón para abrir el diálogo de impresión de QR", () => {
    render(<PrintTablesQrDialog tables={mockTables} />);
    const triggerBtn = screen.getByRole("button", { name: /imprimir qr de mesas/i });
    expect(triggerBtn).toBeDefined();
  });

  it("abre el diálogo y genera los QR únicamente para las mesas activas", async () => {
    render(<PrintTablesQrDialog tables={mockTables} />);
    const triggerBtn = screen.getByRole("button", { name: /imprimir qr de mesas/i });
    fireEvent.click(triggerBtn);

    // Debe mostrar el título del modal
    expect(screen.getByText(/Tarjetas QR para Mesas/i)).toBeDefined();

    // Debe mostrar únicamente las mesas activas (Mesa 1 y Mesa 2)
    await waitFor(() => {
      expect(screen.getByText("MESA 1")).toBeDefined();
      expect(screen.getByText("MESA 2")).toBeDefined();
      expect(screen.queryByText("MESA 3")).toBeNull();
    });

    // Debe mostrar la red Wi-Fi configurada en el restaurante
    expect(screen.getAllByText(/TacosElRey_Invitados/i).length).toBeGreaterThan(0);

    // Debe haber botón para mandar a imprimir
    expect(screen.getByRole("button", { name: /mandar a imprimir/i })).toBeDefined();
  });

  it("permite alternar entre formatos de carpa plegable y sticker de esquina", async () => {
    render(<PrintTablesQrDialog tables={mockTables} />);
    fireEvent.click(screen.getByRole("button", { name: /imprimir qr de mesas/i }));

    const tentBtn = screen.getByRole("button", { name: /carpa plegable/i });
    const stickerBtn = screen.getByRole("button", { name: /sticker de esquina/i });

    expect(tentBtn).toBeDefined();
    expect(stickerBtn).toBeDefined();

    // Cambiar a Carpa Plegable
    fireEvent.click(tentBtn);
    await waitFor(() => {
      expect(screen.getAllByText(/1. Escanea · 2. Ordena platillos/i).length).toBeGreaterThan(0);
    });

    // Cambiar a Sticker
    fireEvent.click(stickerBtn);
    expect(stickerBtn.className).toContain("bg-brand");
  });

  it("permite activar el conmutador de QR en color de marca", async () => {
    render(<PrintTablesQrDialog tables={mockTables} />);
    fireEvent.click(screen.getByRole("button", { name: /imprimir qr de mesas/i }));

    const brandColorCheckbox = screen.getByLabelText(/QR en color de marca/i) as HTMLInputElement;
    expect(brandColorCheckbox.checked).toBe(false);

    fireEvent.click(brandColorCheckbox);
    expect(brandColorCheckbox.checked).toBe(true);
  });
});
