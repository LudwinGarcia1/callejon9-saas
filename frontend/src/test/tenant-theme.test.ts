import { describe, expect, it } from "vitest";
import {
  DEFAULT_IDENTITY,
  DISPLAY_FONT_STACK,
  hexToHue,
  hueToHex,
  identityStyle,
  monogramOf,
  resolveIdentity,
  type TenantIdentity,
} from "@/lib/tenant-theme";

describe("tenant branding boundaries", () => {
  it("preserves known branding and falls back for unknown slugs", () => {
    expect(resolveIdentity("cafeteria-norte")).toMatchObject({ hue: 152, displayFont: "grotesk" });
    expect(resolveIdentity({ brandHue: 225, displayFont: "sans", themeMode: "dark" })).toMatchObject({
      hue: 225,
      displayFont: "sans",
      mode: "dark",
    });
    expect(resolveIdentity("unknown")).toEqual(DEFAULT_IDENTITY);
    expect(resolveIdentity(undefined)).toEqual(DEFAULT_IDENTITY);
  });
  it("bounds numeric CSS variables", () => {
    expect(identityStyle({ ...DEFAULT_IDENTITY, hue: -1, hueDark: 361, chroma: 2, chromaDark: -1 }))
      .toMatchObject({ "--brand-hue": "0", "--brand-hue-dark": "360", "--brand-chroma": "0.4", "--brand-chroma-dark": "0" });
  });
  it.each([NaN, Infinity, -Infinity])("rejects nonfinite branding %s", (value) => {
    expect(identityStyle({ ...DEFAULT_IDENTITY, hue: value, chroma: value }))
      .toMatchObject({ "--brand-hue": "34", "--brand-chroma": "0.13" });
  });
  it("rejects CSS fragments and prototype keys at the runtime boundary", () => {
    for (const displayFont of ["serif; color:red", "__proto__", "constructor"]) {
      const input = { ...DEFAULT_IDENTITY, hue: "0; color:red", displayFont } as unknown as TenantIdentity;
      expect(identityStyle(input)).toMatchObject({ "--brand-hue": "34",
        "--font-display-family": "var(--font-instrument-serif), Georgia, serif" });
    }
  });
  it("keeps valid limits and produces a fallback monogram", () => {
    expect(identityStyle({ ...DEFAULT_IDENTITY, hue: 360, chroma: 0 })).toMatchObject({ "--brand-hue": "360", "--brand-chroma": "0" });
    expect(monogramOf("  restaurante ")).toBe("R");
    expect(monogramOf(" ")).toBe("C");
    expect(monogramOf(undefined)).toBe("C");
  });

  it("resolves advanced branding layout, radius and mood with defaults", () => {
    const custom = resolveIdentity({
      menuLayout: "editorial",
      cornerRadius: "sharp",
      surfaceMood: "obsidian",
    });
    expect(custom).toMatchObject({
      menuLayout: "editorial",
      cornerRadius: "sharp",
      surfaceMood: "obsidian",
    });
    expect(identityStyle(custom)).toMatchObject({
      "--card-radius": "0.25rem",
    });
  });

  it("supports expanded display fonts: playfair, outfit, cinzel", () => {
    for (const font of ["playfair", "outfit", "cinzel"] as const) {
      const identity = resolveIdentity({ displayFont: font });
      expect(identity.displayFont).toBe(font);
      expect((identityStyle(identity) as Record<string, unknown>)["--font-display-family"]).toBe(DISPLAY_FONT_STACK[font]);
    }
  });

  it("converts HEX to Hue and vice versa for the interactive color picker", () => {
    expect(hexToHue("#ff0000")).toBe(0);
    expect(hexToHue("#00ff00")).toBe(120);
    expect(hexToHue("#0000ff")).toBe(240);
    expect(hexToHue("invalid")).toBe(DEFAULT_IDENTITY.hue);

    const hex = hueToHex(34);
    expect(hex).toMatch(/^#[0-9a-f]{6}$/i);
    expect(hexToHue(hex)).toBeCloseTo(34, -1);
  });
});
