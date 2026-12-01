// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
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

    expect(screen.getByText("los taquitos")).toBeDefined();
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

  const openOrder = {
    id: "o8",
    folio: "FOL-8",
    tableId: "t8",
    waiterId: null,
    guestCount: 2,
    status: "SENT",
    total: 120,
    openedAt: "2026-11-29T18:00:00Z",
    sentToKitchenAt: "2026-11-29T18:01:00Z",
    closedAt: null,
    items: [{
      id: "i1",
      productId: "p1",
      productName: "Taco Pastor",
      unitPrice: 60,
      quantity: 2,
      kitchenStatus: "PENDING",
      notes: null,
      orderedAt: "2026-11-29T18:00:00Z",
    }],
  };

  it("al pedir la cuenta avisa al mesero y confirma cuando el servidor recibe el aviso", async () => {
    const { toast } = await import("sonner");
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockResolvedValue(openOrder);
    const post = vi.spyOn(api, "post").mockResolvedValue({ success: true, tableNumber: 8 });
    render(<DinerMenuView slug="los-taquitos" tableNumber="8" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    fireEvent.click(screen.getByRole("button", { name: /cuenta/i }));

    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/v1/public/los-taquitos/tables/8/request-bill", {}));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(
      expect.stringContaining("Pedimos tu cuenta"),
      expect.objectContaining({ description: expect.stringContaining("Mesa 8") }),
    ));
    // Aparece en la cuenta y tambien en la tarjeta de seguimiento del pedido.
    expect((await screen.findAllByText(/Taco Pastor/)).length).toBeGreaterThan(0);
    get.mockRestore();
    post.mockRestore();
  });

  it("sin comanda abierta muestra la cuenta vacía y no avisa a nadie", async () => {
    const { toast } = await import("sonner");
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockRejectedValue(new Error("sin comanda"));
    const post = vi.spyOn(api, "post");
    render(<DinerMenuView slug="los-taquitos" tableNumber="8" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    fireEvent.click(screen.getByRole("button", { name: /cuenta/i }));

    expect(await screen.findByText("No hay comanda activa para esta mesa")).toBeDefined();
    expect(post).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
    get.mockRestore();
    post.mockRestore();
  });

  it("avisa al comensal si el pedido de la cuenta no llega al servidor", async () => {
    const { toast } = await import("sonner");
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockResolvedValue(openOrder);
    const post = vi.spyOn(api, "post").mockRejectedValue(new Error("sin red"));
    render(<DinerMenuView slug="los-taquitos" tableNumber="8" initialMenuItems={DEFAULT_MENU_ITEMS} />);

    fireEvent.click(screen.getByRole("button", { name: /cuenta/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(
      expect.stringContaining("No se pudo avisar al mesero"),
    ));
    expect(toast.info).not.toHaveBeenCalledWith(expect.stringContaining("Pedimos tu cuenta"), expect.anything());
    get.mockRestore();
    post.mockRestore();
  });

  const catalog = (overrides: Record<string, unknown> = {}) => ({
    restaurantName: "Los Taquitos",
    slug: "los-taquitos",
    categories: [{ id: "c1", name: "Platos" }],
    products: [
      { id: "p-chile", name: "Chile relleno", description: "", price: 80, categoryId: "c1", vegetarian: true, spicy: true },
      { id: "p-taco", name: "Taco al pastor", description: "", price: 25, categoryId: "c1", vegetarian: false, spicy: false },
      { id: "p-sopa", name: "Sopa de tortilla", description: "", price: 60, categoryId: "c1", vegetarian: true, spicy: false },
    ],
    popularProductIds: ["p-taco"],
    ...overrides,
  });

  async function renderWithCatalog(data: ReturnType<typeof catalog>) {
    const { api } = await import("@/lib/api");
    const get = vi.spyOn(api, "get").mockImplementation(async (path: string) => {
      if (path.endsWith("/catalog")) return data;
      throw new Error("sin comanda");
    });
    render(<DinerMenuView slug="los-taquitos" tableNumber="4" />);
    await screen.findAllByText("Chile relleno");
    return get;
  }

  it("sugiere «Suele pedirse con» solo con acompañantes reales del catálogo", async () => {
    const get = await renderWithCatalog(catalog({ frequentlyOrderedWith: { "p-taco": ["p-sopa"] } }));

    fireEvent.click(screen.getAllByText("Taco al pastor")[0]);
    const section = await screen.findByText("Suele pedirse con");
    expect(section).toBeDefined();
    expect(screen.getAllByText("Sopa de tortilla").length).toBeGreaterThan(1);
    get.mockRestore();
  });

  it("sin evidencia de pedidos no sugiere acompañantes", async () => {
    const get = await renderWithCatalog(catalog());

    fireEvent.click(screen.getAllByText("Chile relleno")[0]);
    expect(screen.queryByText("Suele pedirse con")).toBeNull();
    get.mockRestore();
  });

  it("filtra con las marcas reales del catálogo: picante, vegetariano y popular por ventas", async () => {
    const get = await renderWithCatalog(catalog());

    fireEvent.click(screen.getByRole("button", { name: /Picantes/ }));
    await waitFor(() => expect(screen.queryByText("Taco al pastor")).toBeNull());
    expect(screen.getAllByText("Chile relleno").length).toBeGreaterThan(0);
    expect(screen.queryByText("Sopa de tortilla")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Vegetarianos/ }));
    expect(await screen.findByText("Sopa de tortilla")).toBeDefined();
    expect(screen.queryByText("Taco al pastor")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Populares/ }));
    expect((await screen.findAllByText("Taco al pastor")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Sopa de tortilla")).toBeNull();
    expect(screen.queryByText(/No encontramos platillos/)).toBeNull();
    get.mockRestore();
  });

  it("no ofrece filtros sin platillos que los cumplan", async () => {
    const get = await renderWithCatalog(catalog({
      products: [
        { id: "p-chile", name: "Chile relleno", description: "", price: 80, categoryId: "c1", vegetarian: false, spicy: true },
      ],
      popularProductIds: [],
    }));

    expect(screen.getByRole("button", { name: /Picantes/ })).toBeDefined();
    expect(screen.queryByRole("button", { name: /Vegetarianos/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Populares/ })).toBeNull();
    get.mockRestore();
  });

  it("sin marcas en el catálogo no muestra la barra de filtros", async () => {
    const get = await renderWithCatalog(catalog({
      products: [{ id: "p-chile", name: "Chile relleno", description: "", price: 80, categoryId: "c1" }],
      popularProductIds: undefined,
    }));

    expect(screen.queryByText("Filtro rápido:")).toBeNull();
    get.mockRestore();
  });

  it("no inventa etiquetas, tiempos ni descripciones a partir del nombre del platillo", async () => {
    const get = await renderWithCatalog(catalog({
      products: [
        { id: "p-chile", name: "Chile relleno", description: "", price: 80, categoryId: "c1" },
        { id: "p-cafe", name: "Café americano", description: "", price: 35, categoryId: "c1" },
        { id: "p-pan", name: "Pan de elote horneado", description: "", price: 40, categoryId: "c1" },
      ],
      popularProductIds: [],
    }));

    expect(screen.queryByText(/min/)).toBeNull();
    expect(screen.queryByText(/Recién hecho|Horneado hoy|Fresco del día|Al momento|Especialidad/i)).toBeNull();
    expect(screen.queryByText(/ingredientes frescos|preparado al momento|receta artesanal/i)).toBeNull();
    expect(screen.queryByText("El más pedido")).toBeNull();

    fireEvent.click(screen.getAllByText("Café americano")[0]);
    expect(screen.queryByText(/min/)).toBeNull();
    expect(screen.queryByText(/ingredientes frescos|preparado al momento/i)).toBeNull();
    get.mockRestore();
  });

  it("destaca como «El más pedido» solo un platillo con ventas reales", async () => {
    const get = await renderWithCatalog(catalog());

    expect(await screen.findByText("El más pedido")).toBeDefined();
    expect(screen.getAllByText("Taco al pastor").length).toBeGreaterThan(1);
    get.mockRestore();
  });

  it("tras un segundo pedido, el seguimiento muestra la comanda completa de la mesa", async () => {
    const { api } = await import("@/lib/api");
    const line = (id: string, productName: string) => ({
      id, productId: id, productName, unitPrice: 50, quantity: 1,
      kitchenStatus: "PENDING", notes: null, orderedAt: "2026-11-29T18:00:00Z",
    });
    const firstOrder = { ...openOrder, items: [line("i1", "Guacamole")] };
    const fullOrder = { ...openOrder, items: [line("i1", "Guacamole"), line("i2", "Tacos al pastor")] };
    const get = vi.spyOn(api, "get").mockImplementation(async (path: string) => {
      if (path.endsWith("/order")) return firstOrder;
      throw new Error("sin catálogo");
    });
    const post = vi.spyOn(api, "post").mockResolvedValue(fullOrder);
    render(<DinerMenuView slug="los-taquitos" tableNumber="3" initialMenuItems={DEFAULT_MENU_ITEMS} />);
    const tracking = await screen.findByRole("region", { name: "Seguimiento de tu pedido" });
    expect(within(tracking).getAllByRole("listitem").filter((li) => /×/.test(li.textContent ?? ""))).toHaveLength(1);

    fireEvent.click(screen.getAllByRole("button", { name: /agregar/i })[0]);
    fireEvent.click(screen.getByText(/ver comanda de la mesa 3/i));
    fireEvent.click(screen.getByRole("button", { name: /Enviar Pedido a Cocina/i }));

    await waitFor(() => expect(post).toHaveBeenCalled());
    await waitFor(() => {
      const card = screen.getByRole("region", { name: "Seguimiento de tu pedido" });
      expect(within(card).getByText(/Tacos al pastor/)).toBeDefined();
      expect(within(card).getByText(/Guacamole/)).toBeDefined();
    });
    get.mockRestore();
    post.mockRestore();
  });
});
