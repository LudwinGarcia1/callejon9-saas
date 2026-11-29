import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * El modo oscuro solo funciona si `.dark` redefine cada color que define
 * `:root`. Un token que falte en `.dark` (o que quede en otro selector, como
 * pasó con `[data-density="spacious"]`) se queda con su valor claro: fondo
 * rosa claro con texto casi blanco en modo oscuro.
 */
const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8").replace(/\r\n/g, "\n");

function declaredIn(selector: string): Map<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  expect(start, `no existe el bloque ${selector}`).toBeGreaterThanOrEqual(0);
  const end = css.indexOf("\n}", start);
  const body = css.slice(start, end);
  return new Map([...body.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2].trim()]));
}

// Datos del restaurante o del sistema que no cambian con el modo.
const MODE_INDEPENDENT = new Set([
  "--brand-hue",
  "--brand-chroma",
  "--brand-hue-dark",
  "--brand-chroma-dark",
  "--font-display-family",
  "--radius",
]);

describe("tokens de tema", () => {
  const light = declaredIn(":root");
  const dark = declaredIn(".dark");

  it("el modo oscuro redefine cada color del modo claro", () => {
    const missing = [...light.keys()].filter((name) => !MODE_INDEPENDENT.has(name) && !dark.has(name));
    expect(missing).toEqual([]);
  });

  it("los tintes y tonos de estado del modo oscuro son oscuros", () => {
    for (const name of ["--brand-tint", "--tone-green-bg", "--tone-brand-bg", "--tone-amber-bg", "--tone-neutral-bg", "--card", "--popover"]) {
      const value = dark.get(name) ?? "";
      const lightness = Number(/oklch\(\s*([\d.]+)/.exec(value)?.[1]);
      expect(lightness, `${name} = ${value}`).toBeLessThan(0.4);
    }
  });

  it("las densidades solo ajustan tamaños, no colores", () => {
    for (const density of ["compact", "comfortable", "spacious"]) {
      const names = [...declaredIn(`[data-density="${density}"]`).keys()];
      expect(names.filter((name) => !name.startsWith("--density-") && name !== "--control-height")).toEqual([]);
    }
  });
});
