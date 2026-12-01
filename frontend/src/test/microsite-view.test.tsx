// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { MicrositeView, type PublicMicrositeCatalog } from "../app/m/[slug]/microsite-view";

afterEach(cleanup);

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

const SAMPLE_CATALOG: PublicMicrositeCatalog = {
  restaurantName: "Brasa & Humo",
  slug: "brasa-humo",
  brandHue: 22,
  brandChroma: 0.14,
  brandHueDark: 30,
  brandChromaDark: 0.14,
  themeMode: "light",
  displayFont: "playfair",
  menuLayout: "grid",
  cornerRadius: "classic",
  surfaceMood: "warm_paper",
  slogan: "Cortes al carbón y mixología de autor",
  promoBannerText: "🔥 Jueves de Rib Eye con 25% de descuento",
  storyText: "Desde 2019 encendemos la parrilla con mezquite del norte y productores locales.",
  openingHours: "Mar–Dom · 13:00 a 23:30",
  address: "Av. Sonora 145, Condesa",
  googleMapsUrl: "https://maps.google.com/?q=Brasa+y+Humo",
  phoneNumber: "+52 55 9876 5432",
  instagramHandle: "brasayhumo_mx",
  whatsappNumber: "525598765432",
  wifiSsid: "Brasa_Invitados",
  wifiPassword: "mezquite2026",
  timezone: "America/Mexico_City",
  activeTables: [1, 3, 7, 10],
  categories: [
    { id: "c-cortes", name: "Cortes" },
    { id: "c-bebidas", name: "Bebidas" },
  ],
  products: [
    {
      id: "p-ribeye",
      name: "Rib Eye Prime 400g",
      description: "Asado al carbón con mantequilla de ajo rostizado",
      price: 360,
      originalPrice: 480,
      imageUrl: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=",
      featured: true,
      glutenFree: true,
      categoryId: "c-cortes",
    },
    {
      id: "p-limonada",
      name: "Limonada de Frutos Rojos",
      description: "Infusión fría natural con menta fresca",
      price: 65,
      vegetarian: true,
      isNew: true,
      categoryId: "c-bebidas",
    },
  ],
};

describe("MicrositeView (/m/[slug])", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renderiza identidad, historia, horario, dirección, redes y sincroniza tokens en documentElement", () => {
    render(<MicrositeView slug="brasa-humo" initialCatalog={SAMPLE_CATALOG} />);

    expect(screen.getAllByText("Brasa & Humo").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Cortes al carbón/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Jueves de Rib Eye/i)).toBeDefined();
    expect(screen.getByText(/encendemos la parrilla con mezquite/i)).toBeDefined();
    expect(screen.getAllByText(/Mar–Dom · 13:00 a 23:30/i).length).toBeGreaterThan(0);
    expect(screen.getByText("Av. Sonora 145, Condesa")).toBeDefined();
    expect(screen.getByText("Brasa_Invitados")).toBeDefined();
    expect(screen.getByText(/Cómo llegar/i)).toBeDefined();
    expect(screen.getByText(/WhatsApp/i)).toBeDefined();
    expect(screen.getByText(/@brasayhumo_mx/i)).toBeDefined();

    expect(document.documentElement.style.getPropertyValue("--brand-hue")).toBe("22");
    expect(document.documentElement.getAttribute("data-surface-mood")).toBe("warm_paper");
  });

  it("muestra vitrina de ofertas con precio tachado, filtra la carta y abre detalle de platillo", () => {
    render(<MicrositeView slug="brasa-humo" initialCatalog={SAMPLE_CATALOG} />);

    expect(screen.getAllByText("$480.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("−25%").length).toBeGreaterThan(0);

    // Filtrar por Ofertas en la carta exploratoria
    fireEvent.click(screen.getByRole("button", { name: /Ofertas/i }));
    // Buscar en el input
    const searchInput = screen.getByPlaceholderText(/Buscar platillo/i);
    fireEvent.change(searchInput, { target: { value: "Rib Eye" } });

    // Abrir vista rápida de platillo
    const dishButtons = screen.getAllByText("Rib Eye Prime 400g");
    fireEvent.click(dishButtons[0]);
    expect(screen.getByText(/Ahorras \$120\.00/i)).toBeDefined();
    expect(screen.getByText(/Elegir mesa para ordenar/i)).toBeDefined();
  });

  it("muestra las mesas activas reales con enlaces a /m/[slug]/[table] y permite ingresar mesa manual", () => {
    render(<MicrositeView slug="brasa-humo" initialCatalog={SAMPLE_CATALOG} />);

    const table7Link = screen.getByRole("link", { name: /Mesa\s*7/i });
    expect(table7Link.getAttribute("href")).toBe("/m/brasa-humo/7");

    const manualInput = screen.getByLabelText("Número de mesa");
    fireEvent.change(manualInput, { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: /Abrir menú/i }));
    expect(mockPush).toHaveBeenCalledWith("/m/brasa-humo/12");
  });

  it("calcula el estado Abierto ahora / Cerrado ahora según el horario y abre el Lightbox de la galería", () => {
    // Martes 14:00 en Mexico_City (20:00Z) -> dentro de Mar-Dom 13:00 a 23:30
    const openMoment = new Date("2026-12-01T20:00:00Z");
    render(<MicrositeView slug="brasa-humo" initialCatalog={SAMPLE_CATALOG} now={openMoment} />);

    expect(screen.getAllByText("Abierto ahora").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Cierra a las 23:30/i).length).toBeGreaterThan(0);

    // Abrir Lightbox desde la Galería de Platillos
    fireEvent.click(screen.getByRole("button", { name: /Ampliar foto de Rib Eye Prime 400g/i }));
    expect(screen.getByRole("dialog", { name: /Galería: Rib Eye Prime 400g/i })).toBeDefined();

    // Navegar a la siguiente foto
    fireEvent.click(screen.getByRole("button", { name: /Foto siguiente/i }));
    expect(screen.getByRole("dialog", { name: /Galería: Limonada de Frutos Rojos/i })).toBeDefined();

    // Cerrar Lightbox
    fireEvent.click(screen.getByRole("button", { name: /Cerrar galería/i }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("muestra estado Cerrado ahora fuera del horario laboral", () => {
    // Lunes 15:00 en Mexico_City (21:00Z) -> día cerrado en Mar-Dom
    const closedMoment = new Date("2026-11-30T21:00:00Z");
    render(<MicrositeView slug="brasa-humo" initialCatalog={SAMPLE_CATALOG} now={closedMoment} />);

    expect(screen.getAllByText("Cerrado ahora").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Abre mañana a las 13:00/i).length).toBeGreaterThan(0);
  });
});
