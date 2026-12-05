// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketingSection } from "@/app/(authenticated)/admin/marketing-section";
import { api } from "@/lib/api";
import type { LoyaltyConfigResponse, LoyaltyMember, TenantCoupon } from "@/lib/types";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

describe("MarketingSection (Cupones y Lealtad)", () => {
  let client: QueryClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  });

  afterEach(() => {
    cleanup();
    client.clear();
  });

  function mount() {
    render(
      <QueryClientProvider client={client}>
        <MarketingSection />
      </QueryClientProvider>,
    );
  }

  const sampleCoupons: TenantCoupon[] = [
    {
      id: "cp-1",
      code: "BIENVENIDO15",
      description: "15% en tu primer pedido",
      discountType: "PERCENT",
      discountValue: 15,
      minOrderAmount: 100,
      maxUses: 50,
      usedCount: 4,
      validFrom: "2026-01-01",
      validUntil: "2026-12-31",
      active: true,
      createdAt: "2026-01-01T00:00:00Z",
    },
  ];

  const sampleConfig: LoyaltyConfigResponse = {
    enabled: true,
    stampsTarget: 6,
    rewardTitle: "Postre o bebida de cortesía",
    minSpend: 100,
  };

  const sampleMembers: LoyaltyMember[] = [
    {
      id: "mem-1",
      customerPhone: "5512345678",
      customerName: "Sofía López",
      customerEmail: "sofia@example.com",
      stamps: 4,
      totalVisits: 10,
      rewardsAvailable: 1,
      rewardsRedeemed: 0,
      totalSpent: 1850,
      lastVisitAt: "2026-12-01T18:00:00Z",
      createdAt: "2026-06-01T18:00:00Z",
    },
  ];

  it("muestra cupones, configuración de lealtad y socios con premio listo para canjear", async () => {
    vi.spyOn(api, "get").mockImplementation(async (path) => {
      if (path.includes("/coupons")) return sampleCoupons;
      if (path.includes("/loyalty/config")) return sampleConfig;
      if (path.includes("/loyalty/members")) return sampleMembers;
      return [];
    });
    const postSpy = vi.spyOn(api, "post").mockResolvedValue({
      ...sampleMembers[0],
      rewardsAvailable: 0,
      rewardsRedeemed: 1,
    });

    mount();

    expect(await screen.findByText("BIENVENIDO15")).toBeDefined();
    expect(screen.getByText("15% OFF")).toBeDefined();
    expect(screen.getByText("Sofía López")).toBeDefined();
    expect(screen.getByText("1 premio listo")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Canjear premio" }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith("/api/v1/marketing/loyalty/members/redeem", {
        customerPhone: "5512345678",
      });
    });
  });

  it("permite crear un nuevo cupón desde el formulario", async () => {
    vi.spyOn(api, "get").mockImplementation(async (path) => {
      if (path.includes("/coupons")) return [];
      if (path.includes("/loyalty/config")) return sampleConfig;
      return [];
    });
    const postSpy = vi.spyOn(api, "post").mockResolvedValue({
      ...sampleCoupons[0],
      id: "cp-2",
      code: "VERANO20",
      discountValue: 20,
    });

    mount();

    const codeInput = await screen.findByPlaceholderText("Ej. BIENVENIDO15");
    fireEvent.change(codeInput, { target: { value: "verano20" } });
    fireEvent.click(screen.getByRole("button", { name: /Crear cupón/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        "/api/v1/marketing/coupons",
        expect.objectContaining({ code: "VERANO20", discountType: "PERCENT" }),
      );
    });
  });
});
