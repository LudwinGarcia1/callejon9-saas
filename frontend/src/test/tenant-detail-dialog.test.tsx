// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { TenantDetailDialog } from "@/app/(authenticated)/platform/tenant-detail-dialog";
import { ApiError, api } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import type { Plan, PlatformTenantDetail } from "@/lib/types";

const effects = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: effects }));
vi.mock("@/lib/api", async (original) => ({
  ...await original<typeof import("@/lib/api")>(),
  api: { get: vi.fn(), patch: vi.fn(), put: vi.fn() },
}));
// Radix Select no se puede operar en jsdom; un <select> nativo expone el mismo contrato.
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children }: { value: string; onValueChange: (value: string) => void; children: ReactNode }) =>
    <select aria-label="Plan nuevo" value={value} onChange={(event) => onValueChange(event.target.value)}>
      <option value="">Elige</option>{children}
    </select>,
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ value, children }: { value: string; children: ReactNode }) => <option value={value}>{children}</option>,
}));

const plans: Plan[] = [
  { code: "FREE", name: "Gratis", priceMonthly: 0, maxUsers: 3, maxTables: 5, restaurants: 1 },
  { code: "PRO", name: "Profesional", priceMonthly: 499, maxUsers: 15, maxTables: 30, restaurants: 0 },
];

const detail: PlatformTenantDetail = {
  summary: {
    id: "t-1", name: "Taqueria", slug: "taqueria", active: true, createdAt: "2026-11-01T12:00:00Z",
    planCode: "FREE", planName: "Gratis", priceMonthly: 0, subscriptionStatus: "ACTIVE",
    currentPeriodEnd: "2026-12-01T12:00:00Z",
  },
  timezone: "America/Mexico_City",
  usage: { users: 3, maxUsers: 3, tables: 2, maxTables: 5 },
  history: [{ planCode: "FREE", planName: "Gratis", status: "ACTIVE", startedAt: "2026-11-01T12:00:00Z",
    currentPeriodEnd: "2026-12-01T12:00:00Z", canceledAt: null }],
};

let client: QueryClient;
function mount() {
  client.setQueryData(queryKeys.platform.tenant("t-1"), detail);
  vi.mocked(api.get).mockResolvedValue(detail);
  render(
    <QueryClientProvider client={client}>
      <TenantDetailDialog tenantId="t-1" plans={plans} onOpenChange={() => {}} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
});
afterEach(() => { cleanup(); client.clear(); });

describe("detalle de restaurante en el panel de plataforma", () => {
  it("muestra el uso contra el limite del plan con texto, no solo color", () => {
    mount();
    expect(screen.getByText("3 de 3 · en el límite")).toBeTruthy();
    expect(screen.getByText("2 de 5")).toBeTruthy();
  });

  it("desactivar pide confirmacion antes de llamar a la API", async () => {
    vi.mocked(api.patch).mockResolvedValue({ ...detail, summary: { ...detail.summary, active: false } });
    mount();

    fireEvent.click(screen.getByRole("button", { name: "Desactivar restaurante" }));
    expect(api.patch).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: "¿Desactivar Taqueria?" })).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Desactivar restaurante" }).at(-1)!);
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/v1/platform/tenants/t-1/status", { active: false }));
    await waitFor(() => expect(effects.success).toHaveBeenCalledWith("Taqueria quedó desactivado y sus sesiones se cerraron."));
  });

  it("no ofrece el plan actual y muestra el motivo si el uso no cabe", async () => {
    vi.mocked(api.put).mockRejectedValue(new ApiError(
      { detail: "El restaurante no cabe en el plan PRO: tiene 40 mesas activas (el plan permite 30)." }, 409));
    mount();

    const options = Array.from((screen.getByLabelText("Plan nuevo") as HTMLSelectElement).options).map((o) => o.value);
    expect(options).not.toContain("FREE");

    fireEvent.change(screen.getByLabelText("Plan nuevo"), { target: { value: "PRO" } });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar plan" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cambio" }));

    await waitFor(() => expect(api.put).toHaveBeenCalledWith("/api/v1/platform/tenants/t-1/plan", { planCode: "PRO" }));
    expect(await screen.findByText(/no cabe en el plan PRO/)).toBeTruthy();
  });
});
