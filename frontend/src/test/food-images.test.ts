import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { classifyFood, GENERIC_FOOD_IMAGE, getFoodVisual } from "@/lib/food-images";

describe("imagen automática de un platillo", () => {
  it("unos chilaquiles ya no muestran un cupcake: sin foto fiel, la genérica", () => {
    expect(classifyFood("Chilaquiles verdes", "Desayunos")).toBe("desayuno");
    expect(getFoodVisual("Chilaquiles verdes", "Desayunos").image).toBe(GENERIC_FOOD_IMAGE);
  });

  it("compara palabras completas, no fragmentos", () => {
    expect(classifyFood("Aguacate relleno")).toBeNull(); // «agua» dentro de «aguacate»
    expect(classifyFood("Pollo original")).toBeNull(); // «gin» dentro de «original»
    expect(classifyFood("Filete de res")).toBe("carne"); // «te» dentro de «filete»
    expect(classifyFood("Chicharrón")).toBeNull(); // «ron» dentro de «chicharrón»
    expect(classifyFood("Agua de horchata")).toBe("bebida");
    expect(classifyFood("Té verde")).toBe("cafe");
  });

  it("en el nombre manda la primera coincidencia, con su plural", () => {
    expect(classifyFood("Tacos de carne asada")).toBe("tacos");
    expect(classifyFood("Café con leche")).toBe("cafe");
    expect(classifyFood("Hamburguesa con papas")).toBe("burger");
    expect(classifyFood("Arroz con leche")).toBe("postre");
  });

  it("ante un empate de posición gana la frase más larga", () => {
    expect(classifyFood("Coctel de camarón")).toBe("mariscos");
    expect(classifyFood("Coctel de la casa")).toBe("coctel");
    expect(classifyFood("Filete de pescado")).toBe("mariscos");
  });

  it("usa la descripción solo si apunta a un único platillo", () => {
    expect(classifyFood("Especial de la casa", "", "Pizza con pepperoni y champiñones")).toBe("pizza");
    expect(classifyFood("Especial de la casa", "", "Carne asada con papas y frijoles")).toBeNull();
    expect(getFoodVisual("Especial de la casa", "", "Carne asada con papas").image).toBe(GENERIC_FOOD_IMAGE);
  });

  it("si el nombre no dice nada, usa la categoría", () => {
    expect(classifyFood("Naranja con chía", "Bebidas")).toBe("bebida");
    expect(classifyFood("Orden de suadero", "Tacos")).toBe("tacos");
    expect(classifyFood("Platillo del día", "Platos fuertes")).toBeNull();
  });

  it("descarta una bebida en una categoría de postres y al revés", () => {
    expect(classifyFood("Café americano", "Postres")).toBeNull();
    expect(classifyFood("Pastel de chocolate", "Bebidas")).toBeNull();
    // Una categoría mixta o de comida no descarta nada.
    expect(classifyFood("Concha", "Café y pan")).toBe("pan");
    expect(classifyFood("Café americano", "Desayunos")).toBe("cafe");
  });

  it("tolera datos incompletos", () => {
    expect(getFoodVisual(undefined as unknown as string).image).toBe(GENERIC_FOOD_IMAGE);
  });

  it("cada imagen que puede elegir existe en public/", () => {
    const names = ["Café", "Papas", "Leche", "Hamburguesa", "Tacos", "Alitas", "Arrachera", "Sopa", "Camarones",
      "Pizza", "Pan", "Cerveza", "Margarita", "Ensalada", "Refresco", "Chilaquiles", "Lasaña", "Guacamole",
      "Quesadilla", "Flan", "Platillo"];
    for (const name of names) {
      const image = getFoodVisual(name).image;
      expect(existsSync(join(process.cwd(), "public", image)), `${name} → ${image}`).toBe(true);
    }
  });
});
