// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { DinerMenuView, DEFAULT_MENU_ITEMS } from "../app/m/[slug]/[table]/diner-menu-view";

afterEach(cleanup);

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

describe("DinerMenuView (Auto-pedido y Menú QR)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renderiza correctamente el slug del restaurante y el número de mesa", () => {
    render(<DinerMenuView slug="los-taquitos" tableNumber="5" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    expect(screen.getAllByText("los taquitos").length).toBeGreaterThan(0);
    expect(screen.getByText("Mesa 5")).toBeDefined();
    expect(screen.getAllByText(/RestoHub/i)[0]).toBeDefined();
  });

  it("abre el modal de detalle del platillo con notas sugeridas al hacer clic en un platillo", () => {
    render(<DinerMenuView slug="los-taquitos" tableNumber="5" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    // Tocar el primer platillo
    const itemCards = screen.getAllByText("Guacamole Tradicional con Totopos");
    fireEvent.click(itemCards[0]);

    // Debe abrir el modal con el título y las notas sugeridas
    expect(screen.getByText("Personalización rápida (toca para agregar nota):")).toBeDefined();
    expect(screen.getByRole("button", { name: /agregar a la orden/i })).toBeDefined();
  });

  it("permite agregar productos a la comanda y actualiza la barra flotante", () => {
    render(<DinerMenuView slug="los-taquitos" tableNumber="3" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    // Buscar botones de "Agregar"
    const addButtons = screen.getAllByRole("button", { name: /agregar/i });
    expect(addButtons.length).toBeGreaterThan(0);

    // Agregar el primer platillo
    fireEvent.click(addButtons[0]);

    // Debe mostrar la barra de comanda con 1 producto
    expect(screen.getByText(/ver comanda de la mesa 3/i)).toBeDefined();
  });

  it("permite llamar al mesero y confirma cuando el servidor recibe la llamada", async () => {
    const { toast } = await import("sonner");
    const { api } = await import("@/lib/api");
    const post = vi.spyOn(api, "post").mockResolvedValue({ success: true, tableNumber: 2 });
    render(<DinerMenuView slug="los-taquitos" tableNumber="2" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    fireEvent.click(screen.getByRole("button", { name: /mesero/i }));

    expect(post).toHaveBeenCalledWith("/api/v1/public/los-taquitos/tables/2/call-waiter", {});
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(
      expect.stringContaining("Mesero notificado"),
      expect.objectContaining({
        description: expect.stringContaining("Mesa 2"),
      })
    ));
    post.mockRestore();
  });

  it("avisa al comensal si la llamada al mesero no llega al servidor", async () => {
    const { toast } = await import("sonner");
    const { api } = await import("@/lib/api");
    const post = vi.spyOn(api, "post").mockRejectedValue(new Error("sin red"));
    render(<DinerMenuView slug="los-taquitos" tableNumber="2" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    fireEvent.click(screen.getByRole("button", { name: /mesero/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining("No se pudo avisar al mesero"),
    ));
    expect(toast.info).not.toHaveBeenCalledWith(expect.stringContaining("Mesero notificado"), expect.anything());
    post.mockRestore();
  });

  it("permite alternar entre modo oscuro y modo claro con el botón de tema", () => {
    render(<DinerMenuView slug="los-taquitos" tableNumber="5" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    const themeToggleBtn = screen.getByRole("button", { name: /cambiar a modo claro/i });
    expect(themeToggleBtn).toBeDefined();

    // Cambiar a modo claro
    fireEvent.click(themeToggleBtn);

    // El botón ahora debe ofrecer cambiar a modo oscuro
    expect(screen.getByRole("button", { name: /cambiar a modo oscuro/i })).toBeDefined();
  });

  it("muestra sugerencias de maridaje culinario dentro del modal de detalle de platillo", () => {
    render(<DinerMenuView slug="los-taquitos" tableNumber="5" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    // Tocar el primer platillo
    const itemCards = screen.getAllByText("Guacamole Tradicional con Totopos");
    fireEvent.click(itemCards[0]);

    // Debe mostrar la sección de maridaje sugerido
    expect(screen.getByText(/¿Algo refrescante para beber\?/i)).toBeDefined();
  });

  it("permite pedir la cuenta y notifica a caja", async () => {
    const { toast } = await import("sonner");
    render(<DinerMenuView slug="los-taquitos" tableNumber="8" />);

    const askBillBtn = screen.getByRole("button", { name: /cuenta/i });
    fireEvent.click(askBillBtn);

    expect(toast.info).toHaveBeenCalledWith(
      expect.stringContaining("Solicitud de cuenta enviada"),
      expect.objectContaining({
        description: expect.stringContaining("Mesa 8"),
      })
    );
  });

  it("renderiza el layout editorial panorámico cuando la identidad del tenant lo define", async () => {
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockResolvedValue({
      restaurantName: "Parrilla del Norte",
      slug: "parrilla-norte",
      menuLayout: "editorial",
      cornerRadius: "sharp",
      surfaceMood: "obsidian",
      categories: [{ id: "cat-1", name: "Cortes" }],
      products: [
        { id: "p-1", name: "Rib Eye Prime 400g", description: "Asado a la leña", price: 450, categoryId: "cat-1" },
      ],
    });

    render(<DinerMenuView slug="parrilla-norte" tableNumber="12" />);

    await waitFor(() => {
      expect(screen.getAllByText("Parrilla del Norte").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Rib Eye Prime 400g").length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Asado a la leña/i).length).toBeGreaterThan(0);
    });

    get.mockRestore();
  });

  it("renderiza el layout bistró de alta densidad cuando la identidad del tenant lo define", async () => {
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockResolvedValue({
      restaurantName: "Café Bistró París",
      slug: "cafe-bistro",
      menuLayout: "bistro",
      cornerRadius: "organic",
      surfaceMood: "warm_paper",
      categories: [{ id: "cat-cafe", name: "Cafetería" }],
      products: [
        { id: "p-croissant", name: "Croissant de Mantequilla", description: "Hojaldre artesanal francés", price: 65, categoryId: "cat-cafe" },
      ],
    });

    render(<DinerMenuView slug="cafe-bistro" tableNumber="2" />);

    await waitFor(() => {
      expect(screen.getAllByText("Café Bistró París").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Croissant de Mantequilla").length).toBeGreaterThan(0);
      expect(screen.getAllByText("$65.00").length).toBeGreaterThan(0);
    });

    get.mockRestore();
  });

  it("renderiza banner promocional destacado, credenciales Wi-Fi y redes sociales en el menú", async () => {
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockResolvedValue({
      restaurantName: "La Pergola Ristorante",
      slug: "la-pergola",
      slogan: "Auténtica pasta italiana",
      promoBannerText: "🔥 2x1 en Pizzas Artesanales todos los Martes",
      instagramHandle: "lapergola_mx",
      whatsappNumber: "525512345678",
      wifiSsid: "Pergola_Invitados",
      wifiPassword: "pastaitaliana",
      categories: [{ id: "c-1", name: "Pastas" }],
      products: [{ id: "p-1", name: "Fettuccine Alfredo", description: "Salsa cremosa con parmesano", price: 180, categoryId: "c-1" }],
    });

    render(<DinerMenuView slug="la-pergola" tableNumber="7" />);

    // Verificar Banner Promocional
    await waitFor(() => {
      expect(screen.getByText(/2x1 en Pizzas Artesanales/i)).toBeDefined();
    });

    // Cerrar el banner promocional
    const closePromoBtn = screen.getByRole("button", { name: /cerrar banner de promoción/i });
    fireEvent.click(closePromoBtn);
    expect(screen.queryByText(/2x1 en Pizzas Artesanales/i)).toBeNull();

    // Verificar Wi-Fi en el footer
    expect(screen.getByText(/Pergola_Invitados/i)).toBeDefined();
    expect(screen.getByText(/pastaitaliana/i)).toBeDefined();

    // Verificar Redes Sociales
    expect(screen.getByText("@lapergola_mx")).toBeDefined();
    expect(screen.getByText("WhatsApp")).toBeDefined();

    get.mockRestore();
  });

  it("sincroniza el tono de marca, tipografía, atmósfera y modo en documentElement para que el color aplique en móvil", async () => {
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockResolvedValue({
      restaurantName: "Papas",
      slug: "mispapas",
      brandHue: 294,
      brandChroma: 0.13,
      brandHueDark: 294,
      brandChromaDark: 0.14,
      themeMode: "light",
      displayFont: "playfair",
      surfaceMood: "warm_paper",
      cornerRadius: "organic",
      promoBannerText: "2 X 1 en bebidas",
      categories: [{ id: "c-1", name: "Bebidas" }],
      products: [{ id: "p-1", name: "Cafe", description: "Cafe", price: 1, categoryId: "c-1" }],
    });

    const { container } = render(<DinerMenuView slug="mispapas" tableNumber="1" />);

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue("--brand-hue")).toBe("294");
      expect(document.documentElement.style.getPropertyValue("--font-display-family")).toContain("playfair");
      expect(document.documentElement.getAttribute("data-surface-mood")).toBe("warm_paper");
      expect(document.documentElement.classList.contains("dark")).toBe(false);
    });

    const themedRoot = container.querySelector('[data-tenant-theme="light"]');
    expect(themedRoot).not.toBeNull();

    get.mockRestore();
  });

  it("muestra foto personalizada, precio tachado con descuento y etiquetas gastronómicas del platillo", async () => {
    const { api } = await import("@/lib/api");
    const customImg = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
    const get = vi.spyOn(api, "get").mockResolvedValue({
      restaurantName: "Bistró Maya",
      slug: "bistro-maya",
      menuLayout: "grid",
      categories: [{ id: "cat-1", name: "Especiales" }],
      products: [
        {
          id: "p-promo",
          name: "Tacos de Rib Eye",
          description: "Con tuétano asado y salsa tatemada",
          price: 160,
          originalPrice: 200,
          imageUrl: customImg,
          featured: true,
          spicy: true,
          vegetarian: true,
          glutenFree: true,
          isNew: true,
          categoryId: "cat-1",
        },
      ],
    });

    render(<DinerMenuView slug="bistro-maya" tableNumber="4" />);

    await waitFor(() => {
      expect(screen.getAllByText("Tacos de Rib Eye").length).toBeGreaterThan(0);
    });

    const imgs = screen.getAllByAltText("Tacos de Rib Eye") as HTMLImageElement[];
    expect(imgs.some((img) => img.getAttribute("src") === customImg)).toBe(true);

    expect(screen.getAllByText("$200.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("−20%").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Nuevo/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Picante/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Sin gluten/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Ofertas/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Sin gluten/i })).toBeDefined();

    get.mockRestore();
  });

  it("aplica saludo por horario, filtra categorías programadas, muestra banner estacional y reseñas Google al pedir la cuenta", async () => {
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockImplementation(async (path: string) => {
      if (path.endsWith("/catalog")) {
        return {
          restaurantName: "Café Sol",
          slug: "cafe-sol",
          timezone: "America/Mexico_City",
          seasonalTheme: "FIESTAS_PATRIAS",
          currencyCode: "USD",
          tipPresets: "5,10,15",
          googleReviewsUrl: "https://g.page/r/cafe-sol/review",
          categories: [
            { id: "cat-br", name: "Desayunos", availableFrom: "07:00", availableUntil: "12:30" },
            { id: "cat-hh", name: "Happy Hour", availableFrom: "17:00", availableUntil: "20:00" },
          ],
          products: [
            {
              id: "p-br",
              name: "Chilaquiles Verdes",
              description: "Con crema y queso fresco",
              price: 12,
              categoryId: "cat-br",
            },
            {
              id: "p-hh",
              name: "Mezcalita de Maracuyá",
              description: "Coctel artesanal 2x1",
              price: 9,
              categoryId: "cat-hh",
            },
          ],
        };
      }
      return {
        id: "ord-1",
        folio: "ORD-10",
        tableId: "t-1",
        waiterId: null,
        guestCount: 2,
        status: "SENT",
        total: 12,
        openedAt: "2026-12-01T15:00:00Z",
        sentToKitchenAt: "2026-12-01T15:00:00Z",
        closedAt: null,
        items: [
          {
            id: "oi-1",
            productId: "p-br",
            productName: "Chilaquiles Verdes",
            unitPrice: 12,
            quantity: 1,
            kitchenStatus: "PENDING",
            notes: null,
          },
        ],
      };
    });

    // 09:30 hora CDMX (15:30Z): Desayunos activo, Happy Hour fuera de horario
    render(
      <DinerMenuView
        slug="cafe-sol"
        tableNumber="2"
        now={new Date("2026-12-01T15:30:00Z")}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Chilaquiles Verdes").length).toBeGreaterThan(0);
    });

    // Saludo matutino y banner estacional
    expect(screen.getByTestId("menu-time-greeting").textContent).toContain("¡Buenos días!");
    expect(screen.getByRole("region", { name: /Ambiente estacional: Fiestas Patrias/i })).toBeDefined();

    // Happy Hour está oculto por horario hasta pulsar "Ver toda la carta"
    expect(screen.queryByText("Mezcalita de Maracuyá")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Ver toda la carta/i }));
    expect(await screen.findByText("Mezcalita de Maracuyá")).toBeDefined();

    // Abrir "Cuenta": propinas configurables (5%, 10%, 15%) + USD + tarjeta de Google Reviews
    fireEvent.click(screen.getByRole("button", { name: /Cuenta/i }));
    expect(await screen.findByTestId("diner-google-reviews-card")).toBeDefined();
    expect(screen.getByText(/¡Califícanos en Google!/i)).toBeDefined();
    expect(screen.getByRole("button", { name: "5%" })).toBeDefined();
    expect(screen.getAllByText(/USD/i).length).toBeGreaterThan(0);

    get.mockRestore();
  });

  it("soporta modificadores con costo extra, menú bilingüe ES/EN y división de cuenta por platillo", async () => {
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockImplementation(async (url: string) => {
      if (url.includes("/catalog")) {
        return {
          restaurantName: "Bistró Mar",
          slug: "bistro-mar",
          timezone: "America/Mexico_City",
          currencyCode: "MXN",
          tipPresets: "10,15,20",
          bilingualMenuEnabled: true,
          categories: [{ id: "cat-1", name: "Platos Fuertes", nameEn: "Main Courses" }],
          products: [
            {
              id: "p-burger",
              name: "Hamburguesa Trufada",
              nameEn: "Truffle Burger",
              description: "Carne angus con queso suizo",
              descriptionEn: "Angus beef with Swiss cheese",
              price: 200,
              categoryId: "cat-1",
              modifierGroups: [
                {
                  id: "g-ext",
                  name: "Extras",
                  nameEn: "Add-ons",
                  required: false,
                  multiSelect: true,
                  maxSelect: 2,
                  options: [
                    { id: "opt-bacon", name: "Tocino extra", nameEn: "Extra bacon", priceDelta: 30 },
                  ],
                },
              ],
            },
          ],
        };
      }
      return {
        id: "ord-split-1",
        folio: "ORD-55",
        tableId: "t-5",
        waiterId: null,
        guestCount: 2,
        status: "SENT",
        total: 460,
        openedAt: "2026-12-01T18:00:00Z",
        sentToKitchenAt: "2026-12-01T18:00:00Z",
        closedAt: null,
        items: [
          {
            id: "oi-burger",
            productId: "p-burger",
            productName: "Hamburguesa Trufada",
            unitPrice: 230,
            quantity: 2,
            paidQuantity: 0,
            kitchenStatus: "READY",
            notes: null,
            modifiers: [{ groupName: "Extras", optionName: "Tocino extra", priceDelta: 30 }],
          },
        ],
      };
    });

    render(<DinerMenuView slug="bistro-mar" tableNumber="5" />);

    await waitFor(() => {
      expect(screen.getAllByText("Hamburguesa Trufada").length).toBeGreaterThan(0);
    });

    // 1) Modificadores con costo extra (+$30 -> $230)
    fireEvent.click(screen.getAllByText("Hamburguesa Trufada")[0]);
    fireEvent.click(screen.getByRole("button", { name: /Tocino extra/i }));
    expect(screen.getAllByText(/\$230\.00/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Agregar a la orden/i }));

    // 2) División de cuenta por platillo
    fireEvent.click(screen.getByRole("button", { name: /Cuenta/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Dividir por platillo/i }));
    fireEvent.click(screen.getByRole("button", { name: /Elegir 1 Hamburguesa Trufada/i }));
    expect(screen.getByRole("button", { name: /Pagar mi parte con Mercado Pago/i })).toBeDefined();

    // 3) Menú Bilingüe ES / EN
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getAllByText("Truffle Burger").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Main Courses/i).length).toBeGreaterThan(0);
    expect(screen.getByText("Table 5")).toBeDefined();

    get.mockRestore();
  });
});
