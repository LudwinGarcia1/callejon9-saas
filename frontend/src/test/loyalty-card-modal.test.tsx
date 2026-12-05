// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoyaltyCardModal } from "@/components/shared/loyalty-card-modal";
import { api } from "@/lib/api";
import type { LoyaltyCardResponse } from "@/lib/types";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("LoyaltyCardModal (Tarjeta de Sellos Digital)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("muestra el progreso de sellos y el banner de premio disponible al consultar un socio", async () => {
    const card: LoyaltyCardResponse = {
      enabled: true,
      stampsTarget: 6,
      rewardTitle: "Postre artesanal gratis",
      minSpend: 100,
      member: {
        id: "m-1",
        customerPhone: "5512345678",
        customerName: "Carlos Ruiz",
        customerEmail: null,
        stamps: 4,
        totalVisits: 10,
        rewardsAvailable: 1,
        rewardsRedeemed: 0,
        totalSpent: 2000,
        lastVisitAt: null,
        createdAt: "2026-01-01T00:00:00Z",
      },
    };
    vi.spyOn(api, "get").mockResolvedValue(card);

    render(
      <LoyaltyCardModal
        slug="mispapas"
        restaurantName="Mis Papas"
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Teléfono o WhatsApp"), {
      target: { value: "5512345678" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Ver sellos/i }));

    expect(await screen.findByText("Carlos Ruiz")).toBeDefined();
    expect(screen.getByText("4 / 6")).toBeDefined();
    expect(screen.getByText(/Tienes 1 premio\(s\) listo\(s\)/i)).toBeDefined();
  });

  it("permite activar tarjeta gratis cuando el teléfono todavía no está registrado", async () => {
    vi.spyOn(api, "get").mockResolvedValue({
      enabled: true,
      stampsTarget: 5,
      rewardTitle: "Bebida gratis",
      minSpend: 0,
      member: null,
    } satisfies LoyaltyCardResponse);

    const postSpy = vi.spyOn(api, "post").mockResolvedValue({
      enabled: true,
      stampsTarget: 5,
      rewardTitle: "Bebida gratis",
      minSpend: 0,
      member: {
        id: "m-new",
        customerPhone: "5599887766",
        customerName: "María Gómez",
        customerEmail: null,
        stamps: 0,
        totalVisits: 0,
        rewardsAvailable: 0,
        rewardsRedeemed: 0,
        totalSpent: 0,
        lastVisitAt: null,
        createdAt: "2026-12-01T00:00:00Z",
      },
    } satisfies LoyaltyCardResponse);

    render(
      <LoyaltyCardModal
        slug="mispapas"
        restaurantName="Mis Papas"
        isOpen={true}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Teléfono o WhatsApp"), {
      target: { value: "5599887766" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Ver sellos/i }));

    const nameInput = await screen.findByLabelText("Tu nombre");
    fireEvent.change(nameInput, { target: { value: "María Gómez" } });
    fireEvent.click(screen.getByRole("button", { name: /Activar mi tarjeta gratis/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/api/v1/public/mispapas/loyalty/enroll",
        expect.objectContaining({ customerPhone: "5599887766", customerName: "María Gómez" }),
      );
    });
    expect(await screen.findByText("María Gómez")).toBeDefined();
  });
});
