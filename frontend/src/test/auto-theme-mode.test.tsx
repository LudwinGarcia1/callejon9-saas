// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { usePrefersDark } from "@/hooks/use-prefers-dark";
import { autoThemeMode, resolveThemeMode } from "@/lib/theme-mode";

describe("modo automático", () => {
  const off = { prefersDark: false, darkStation: false, restaurantDark: false };

  it("con el sistema en oscuro, Administración y Mesas también van en oscuro", () => {
    expect(autoThemeMode({ ...off, prefersDark: true })).toBe("dark");
    expect(resolveThemeMode("auto", autoThemeMode({ ...off, prefersDark: true }))).toBe("dark");
  });

  it("caja, cocina y un restaurante oscuro siguen en oscuro aunque el sistema esté en claro", () => {
    expect(autoThemeMode({ ...off, darkStation: true })).toBe("dark");
    expect(autoThemeMode({ ...off, restaurantDark: true })).toBe("dark");
    expect(autoThemeMode(off)).toBe("light");
  });

  it("una preferencia fija gana sobre el sistema", () => {
    expect(resolveThemeMode("light", autoThemeMode({ ...off, prefersDark: true }))).toBe("light");
  });
});

describe("usePrefersDark", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function stubMatchMedia(initial: boolean) {
    let matches = initial;
    const listeners = new Set<() => void>();
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() { return query === "(prefers-color-scheme: dark)" && matches; },
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    }));
    return (next: boolean) => {
      matches = next;
      listeners.forEach((listener) => listener());
    };
  }

  function Probe() {
    return <span data-testid="dark">{String(usePrefersDark())}</span>;
  }

  it("lee la preferencia del sistema y sigue sus cambios", () => {
    const setSystemDark = stubMatchMedia(true);
    render(<Probe />);
    expect(screen.getByTestId("dark").textContent).toBe("true");

    act(() => setSystemDark(false));
    expect(screen.getByTestId("dark").textContent).toBe("false");
  });
});
