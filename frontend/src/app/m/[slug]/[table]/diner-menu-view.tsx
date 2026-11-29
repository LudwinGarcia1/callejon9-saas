"use client";

import { useState, useMemo, useEffect } from "react";
import {
  BellRingIcon,
  CreditCardIcon,
  SearchIcon,
  PlusIcon,
  MinusIcon,
  ShoppingBagIcon,
  XIcon,
  FlameIcon,
  SparklesIcon,
  UtensilsCrossedIcon,
  ChevronRightIcon,
  StarIcon,
  SunIcon,
  MoonIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { MercadoPagoQrModal } from "@/components/shared/mercadopago-qr-modal";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { getFoodVisual, getCategoryEmoji } from "@/lib/food-images";
import { getSmartPairings, classifyFoodType } from "@/lib/food-pairings";
import type { KitchenItemStatus, OrderResponse, OrderStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface DinerMenuViewProps {
  slug: string;
  tableNumber: string;
  initialMenuItems?: MenuItem[];
}

export interface MenuItem {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  description: string;
  price: number;
  popular?: boolean;
  spicy?: boolean;
  vegetarian?: boolean;
}

export interface CartItem {
  item: MenuItem;
  quantity: number;
  notes?: string;
  kitchenStatus?: KitchenItemStatus;
}

interface PublicCatalogApiResponse {
  restaurantName: string;
  slug: string;
  categories: { id: string; name: string }[];
  products: {
    id: string;
    name: string;
    description: string;
    price: number;
    categoryId: string;
    vegetarian?: boolean;
    spicy?: boolean;
  }[];
  /** Los más vendidos de los últimos días; el menú los marca como «Popular». */
  popularProductIds?: string[];
}

type DietaryFilter = "ALL" | "POPULAR" | "VEGETARIAN" | "SPICY";

function matchesDietary(item: MenuItem, filter: DietaryFilter): boolean {
  switch (filter) {
    case "POPULAR":
      return Boolean(item.popular);
    case "VEGETARIAN":
      return Boolean(item.vegetarian);
    case "SPICY":
      return Boolean(item.spicy);
    default:
      return true;
  }
}

export const DEFAULT_MENU_ITEMS: MenuItem[] = [
  // Entradas
  {
    id: "00000000-0000-0000-0000-000000000001",
    categoryId: "cat-entradas",
    categoryName: "Entradas",
    name: "Guacamole Tradicional con Totopos",
    description: "Aguacate fresco machacado al momento con jitomate, cebolla morada, cilantro y chile serrano.",
    price: 95,
    popular: true,
    vegetarian: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000002",
    categoryId: "cat-entradas",
    categoryName: "Entradas",
    name: "Queso Fundido con Chistorra",
    description: "Mezcla de queso Oaxaca y Gouda fundido al comal con chistorra dorada. Acompañado de tortillas de harina.",
    price: 110,
    popular: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000003",
    categoryId: "cat-entradas",
    categoryName: "Entradas",
    name: "Sopa Azteca de Tortilla",
    description: "Caldo de jitomate sazonado con pasilla, tiras de tortilla frita, crema fresca, queso panela y aguacate.",
    price: 85,
  },

  // Platos Fuertes
  {
    id: "00000000-0000-0000-0000-000000000004",
    categoryId: "cat-fuertes",
    categoryName: "Platos fuertes",
    name: "Arrachera Norteña 300g",
    description: "Corte premium a la parrilla con cebollitas cambray, chile toreado, frijoles charros y guacamole.",
    price: 320,
    popular: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000005",
    categoryId: "cat-fuertes",
    categoryName: "Platos fuertes",
    name: "Enchiladas de Mole Poblano",
    description: "Tres enchiladas rellenas de pollo deshebrado, bañadas en mole artesanal con ajonjolí tostado y crema.",
    price: 185,
    spicy: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000006",
    categoryId: "cat-fuertes",
    categoryName: "Platos fuertes",
    name: "Pescado a la Talla Estilo Barra Vieja",
    description: "Filete de robalo asado a las brasas con adobo tradicional de chiles secos y mayonesa con especias.",
    price: 290,
  },
  {
    id: "00000000-0000-0000-0000-000000000007",
    categoryId: "cat-fuertes",
    categoryName: "Platos fuertes",
    name: "Chiles en Nogada Tradicionales",
    description: "Chile poblano relleno de picadillo dulce y salado, bañado en nogada fresca de nuez de Castilla y granada.",
    price: 265,
    popular: true,
  },

  // Bebidas
  {
    id: "00000000-0000-0000-0000-000000000008",
    categoryId: "cat-bebidas",
    categoryName: "Bebidas",
    name: "Agua Fresca de Horchata Artesanal",
    description: "Receta de la casa con arroz remojado, canela en raja y leche condensada (500 ml).",
    price: 45,
    vegetarian: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000009",
    categoryId: "cat-bebidas",
    categoryName: "Bebidas",
    name: "Cerveza Artesanal IPA Mexicana",
    description: "Cerveza de cuerpo medio con notas cítricas y amargor balanceado (355 ml).",
    price: 85,
    popular: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000010",
    categoryId: "cat-bebidas",
    categoryName: "Bebidas",
    name: "Margarita Clásica de Tequila",
    description: "Tequila reposado 100% agave, licor de naranja, jugo de limón fresco y escarchado de sal de grano.",
    price: 135,
  },

  // Postres
  {
    id: "00000000-0000-0000-0000-000000000011",
    categoryId: "cat-postres",
    categoryName: "Postres",
    name: "Flan Napolitano al Caramelo",
    description: "Cremoso flan con caramelo oscuro y un toque de vainilla de Papantla.",
    price: 75,
    vegetarian: true,
  },
  {
    id: "00000000-0000-0000-0000-000000000012",
    categoryId: "cat-postres",
    categoryName: "Postres",
    name: "Pastel de Tres Leches Tradicional",
    description: "Bizcocho esponjoso bañado en tres leches con canela y fresa fresca.",
    price: 90,
    popular: true,
    vegetarian: true,
  },
];

export function DinerMenuView({ slug, tableNumber, initialMenuItems }: DinerMenuViewProps) {
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() => initialMenuItems ?? []);
  const [isLoadingCatalog, setIsLoadingCatalog] = useState<boolean>(
    () => !initialMenuItems || initialMenuItems.length === 0,
  );
  const [restaurantTitle, setRestaurantTitle] = useState<string>(slug.replace(/-/g, " "));
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [activeOrder, setActiveOrder] = useState<{
    folio: string;
    items: CartItem[];
    createdAt: Date;
    status: OrderStatus;
  } | null>(null);
  const [isBillOpen, setIsBillOpen] = useState<boolean>(false);
  const [isMpModalOpen, setIsMpModalOpen] = useState<boolean>(false);
  const [billTipPercent, setBillTipPercent] = useState<number>(10);
  const [loadingBill, setLoadingBill] = useState<boolean>(false);
  const [tableOrderData, setTableOrderData] = useState<OrderResponse | null>(null);
  const [selectedDetailItem, setSelectedDetailItem] = useState<MenuItem | null>(null);
  const [detailQty, setDetailQty] = useState<number>(1);
  const [detailNotes, setDetailNotes] = useState<string>("");
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>("ALL");
  const [themeMode, setThemeMode] = useState<"dark" | "light">("dark");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("resto_qr_theme");
      if (saved === "light" || saved === "dark") {
        setThemeMode(saved);
      }
    } catch {
      // Ignore if localStorage unavailable
    }
  }, []);

  const toggleTheme = () => {
    const next = themeMode === "dark" ? "light" : "dark";
    setThemeMode(next);
    try {
      localStorage.setItem("resto_qr_theme", next);
    } catch {
      // Ignore
    }
  };

  const isLight = themeMode === "light";

  // Carga inicial del catálogo desde la API pública
  useEffect(() => {
    let active = true;
    async function loadCatalog() {
      try {
        if (!initialMenuItems || initialMenuItems.length === 0) {
          setIsLoadingCatalog(true);
        }
        const data = await api.get<PublicCatalogApiResponse>(endpoints.publicMenu.catalog(slug));
        if (active && data) {
          if (data.restaurantName) setRestaurantTitle(data.restaurantName);
          const catMap = new Map((data.categories || []).map((c) => [c.id, c.name]));
          // Las marcas salen del catálogo: «Popular» de las ventas reales y
          // «Vegetariano» y «Picante» de lo que marcó el administrador.
          const popularIds = new Set(data.popularProductIds ?? []);
          const mapped: MenuItem[] = (data.products || []).map((p) => ({
            id: p.id,
            categoryId: p.categoryId,
            categoryName: catMap.get(p.categoryId) || "General",
            name: p.name,
            description: p.description || "",
            price: Number(p.price),
            popular: popularIds.has(p.id),
            vegetarian: Boolean(p.vegetarian),
            spicy: Boolean(p.spicy),
          }));
          setMenuItems(mapped);
        }
      } catch {
        // En caso de error o restaurante sin menú, deja el catálogo vacío (sin productos falsos)
        if (active && (!initialMenuItems || initialMenuItems.length === 0)) {
          setMenuItems([]);
        }
      } finally {
        if (active) {
          setIsLoadingCatalog(false);
        }
      }
    }
    loadCatalog();
    return () => {
      active = false;
    };
  }, [slug, initialMenuItems]);

  // Sincronización periódica de la comanda activa de la mesa con el backend
  useEffect(() => {
    let active = true;
    async function syncActiveOrder() {
      try {
        const order = await api.get<OrderResponse>(endpoints.publicMenu.tableOrder(slug, tableNumber));
        if (!active) return;
        // Solo consideramos comanda activa si tiene platillos y ya fue enviada o está lista
        if (
          order &&
          order.items &&
          order.items.length > 0 &&
          (order.status === "SENT" || order.status === "READY")
        ) {
          setActiveOrder({
            folio: order.folio,
            items: order.items.map((it) => ({
              item: {
                id: it.productId ?? it.id,
                name: it.productName,
                price: it.unitPrice,
                description: "",
                categoryId: "",
                categoryName: "",
              },
              quantity: it.quantity,
              notes: it.notes ?? undefined,
              kitchenStatus: it.kitchenStatus,
            })),
            createdAt: new Date(order.openedAt),
            status: order.status,
          });
          setTableOrderData(order);
        } else if (!order || order.status === "PAID" || order.status === "CANCELED" || (order.items && order.items.length === 0)) {
          setActiveOrder(null);
          setTableOrderData(order && order.items && order.items.length > 0 ? order : null);
        }
      } catch {
        // En caso de que no haya orden abierta en la mesa o error de red, no rompe
      }
    }

    syncActiveOrder();
    const intervalId = setInterval(syncActiveOrder, 5000);
    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, [slug, tableNumber]);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    menuItems.forEach((item) => {
      if (!map.has(item.categoryId)) {
        map.set(item.categoryId, item.categoryName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [menuItems]);

  // Solo se ofrecen los filtros que tienen platillos: un filtro que siempre
  // responde «No encontramos platillos» no le sirve al comensal.
  const dietaryOptions = useMemo(() => {
    const options: { id: DietaryFilter; label: string; icon: string }[] = [
      { id: "POPULAR", label: "Populares", icon: "🔥" },
      { id: "VEGETARIAN", label: "Vegetarianos", icon: "🌱" },
      { id: "SPICY", label: "Picantes", icon: "🌶️" },
    ];
    return options.filter((option) => menuItems.some((item) => matchesDietary(item, option.id)));
  }, [menuItems]);

  // Si el catálogo se recarga y el filtro elegido se queda sin platillos, vuelve a «Todos».
  const activeDietaryFilter: DietaryFilter = dietaryOptions.some((option) => option.id === dietaryFilter)
    ? dietaryFilter
    : "ALL";

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      const matchesCategory =
        selectedCategory === "ALL" || item.categoryId === selectedCategory;
      const matchesQuery =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesDietary(item, activeDietaryFilter) && matchesQuery;
    });
  }, [menuItems, selectedCategory, activeDietaryFilter, searchQuery]);

  const cartTotalAmount = useMemo(() => {
    return cart.reduce((acc, line) => acc + line.item.price * line.quantity, 0);
  }, [cart]);

  const cartTotalItems = useMemo(() => {
    return cart.reduce((acc, line) => acc + line.quantity, 0);
  }, [cart]);

  // Platillo destacado ("Especial de la Casa")
  const featuredItem = useMemo(() => {
    if (searchQuery.trim().length > 0 || selectedCategory !== "ALL" || activeDietaryFilter !== "ALL") return null;
    return filteredItems.find((it) => it.popular) || filteredItems[0] || null;
  }, [filteredItems, searchQuery, selectedCategory, activeDietaryFilter]);

  const handleOpenDetail = (item: MenuItem) => {
    const existing = cart.find((l) => l.item.id === item.id);
    setSelectedDetailItem(item);
    setDetailQty(existing ? existing.quantity : 1);
    setDetailNotes(existing?.notes || "");
  };

  const handleAddDetailToCart = () => {
    if (!selectedDetailItem) return;
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(15);
    }
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === selectedDetailItem.id);
      if (existing) {
        return prev.map((line) =>
          line.item.id === selectedDetailItem.id
            ? { ...line, quantity: detailQty, notes: detailNotes || undefined }
            : line
        );
      }
      return [
        ...prev,
        { item: selectedDetailItem, quantity: detailQty, notes: detailNotes || undefined },
      ];
    });
    toast.success(`Agregaste ${detailQty}× ${selectedDetailItem.name}`, { duration: 2500 });
    setSelectedDetailItem(null);
  };

  const handleAddToCart = (item: MenuItem) => {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(12);
    }
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === item.id);
      if (existing) {
        return prev.map((line) =>
          line.item.id === item.id
            ? { ...line, quantity: line.quantity + 1 }
            : line
        );
      }
      return [...prev, { item, quantity: 1 }];
    });
    toast.success(`Agregaste 1x ${item.name}`, { duration: 2500 });
  };

  const handleDecrement = (itemId: string) => {
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(8);
    }
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === itemId);
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        return prev.filter((line) => line.item.id !== itemId);
      }
      return prev.map((line) =>
        line.item.id === itemId
          ? { ...line, quantity: line.quantity - 1 }
          : line
      );
    });
  };

  const handleUpdateNotes = (itemId: string, notes: string) => {
    setCart((prev) =>
      prev.map((line) =>
        line.item.id === itemId ? { ...line, notes } : line
      )
    );
  };

  const handleSendOrder = async () => {
    if (cart.length === 0) return;
    try {
      const payload = {
        items: cart.map((line) => ({
          productId: line.item.id,
          quantity: line.quantity,
          notes: line.notes || null,
        })),
      };
      const response = await api.post<{ folio: string; status: OrderStatus }>(
        endpoints.publicMenu.sendOrder(slug, tableNumber),
        payload
      );
      setActiveOrder({
        folio: response.folio,
        items: cart.map((line) => ({
          ...line,
          kitchenStatus: "PENDING" as KitchenItemStatus,
        })),
        createdAt: new Date(),
        status: response.status || "SENT",
      });
      setCart([]);
      setIsCartOpen(false);
      toast.success("¡Tu comanda fue enviada a cocina con éxito!", {
        description: `Folio asignado: ${response.folio}`,
      });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "No se pudo enviar la orden a cocina. Inténtalo de nuevo."
      );
    }
  };

  // Confirma solo cuando el servidor recibio la llamada: si falla, el
  // comensal debe saberlo para volver a intentar o llamar en persona.
  const handleCallWaiter = async () => {
    try {
      await api.post(endpoints.publicMenu.callWaiter(slug, tableNumber), {});
      toast.info("🛎️ Mesero notificado", {
        description: `Avisamos al personal: un mesero irá a la Mesa ${tableNumber}.`,
      });
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "No se pudo avisar al mesero. Inténtalo de nuevo.",
      );
    }
  };

  // «Cuenta» muestra el consumo de la mesa y avisa al mesero que lleve el
  // ticket, por la misma via que la campana. Confirma solo cuando el servidor
  // recibio el aviso. Sin comanda no hay ticket que llevar y no se avisa.
  const handleAskBill = async () => {
    setIsBillOpen(true);
    setLoadingBill(true);
    let hasOrder = false;
    try {
      const order = await api.get<OrderResponse>(endpoints.publicMenu.tableOrder(slug, tableNumber));
      setTableOrderData(order);
      hasOrder = order.items.length > 0;
    } catch {
      if (activeOrder) {
        hasOrder = activeOrder.items.length > 0;
        setTableOrderData({
          id: "00000000-0000-0000-0000-000000000000",
          folio: activeOrder.folio,
          tableId: null,
          waiterId: null,
          guestCount: 1,
          status: activeOrder.status,
          total: activeOrder.items.reduce((acc, it) => acc + it.item.price * it.quantity, 0),
          openedAt: activeOrder.createdAt.toISOString(),
          sentToKitchenAt: activeOrder.createdAt.toISOString(),
          closedAt: null,
          items: activeOrder.items.map((it, idx) => ({
            id: `item-${idx}`,
            productId: it.item.id,
            productName: it.item.name,
            unitPrice: it.item.price,
            quantity: it.quantity,
            kitchenStatus: "PENDING",
            notes: it.notes || null,
            orderedAt: activeOrder.createdAt.toISOString(),
          })),
        });
      } else {
        setTableOrderData(null);
      }
    } finally {
      setLoadingBill(false);
    }
    if (!hasOrder) {
      return;
    }
    try {
      await api.post(endpoints.publicMenu.requestBill(slug, tableNumber), {});
      toast.info("💳 Pedimos tu cuenta", {
        description: `Avisamos al mesero: llevará la cuenta a la Mesa ${tableNumber}.`,
      });
    } catch (error) {
      toast.error(
        error instanceof ApiError
          ? error.message
          : "No se pudo avisar al mesero. Inténtalo de nuevo o pídela en persona.",
      );
    }
  };

  return (
    <div
      className={cn(
        "min-h-screen flex flex-col pb-32 max-w-4xl mx-auto shadow-2xl transition-colors duration-200",
        isLight
          ? "bg-[#faf7f2] text-stone-900 selection:bg-amber-500 selection:text-white"
          : "bg-neutral-950 text-neutral-100 selection:bg-amber-500 selection:text-neutral-950"
      )}
    >
      {/* HEADER HERO SUPERIOR */}
      <header
        className={cn(
          "relative sticky top-0 z-30 backdrop-blur-xl border-b px-4 pt-4 pb-3.5 sm:px-6 transition-colors duration-200",
          isLight
            ? "bg-[#faf7f2]/95 border-stone-200/90 shadow-sm"
            : "bg-neutral-900/90 border-neutral-800/80 shadow-lg shadow-black/40"
        )}
      >
        {/* Ambient Glow */}
        <div className="absolute top-0 right-1/4 w-72 h-36 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[10px] sm:text-xs uppercase font-extrabold tracking-wider text-amber-500">
                <SparklesIcon className="w-2.5 h-2.5" /> RestoHub
              </span>
              <span className="text-neutral-500 text-xs">•</span>
              <Badge className="bg-emerald-500/15 text-emerald-500 border-emerald-500/30 font-extrabold px-2 py-0.5 text-xs flex items-center gap-1.5 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Mesa {tableNumber}
              </Badge>
            </div>
            <h1
              className={cn(
                "text-xl sm:text-2xl font-black capitalize tracking-tight leading-tight truncate mt-1",
                isLight ? "text-stone-900" : "text-white"
              )}
            >
              {restaurantTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {/* BOTÓN CONMUTADOR DE TEMA */}
            <button
              onClick={toggleTheme}
              aria-label={isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
              title={isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
              className={cn(
                "h-9 px-2.5 rounded-xl border flex items-center justify-center transition-all shadow-sm active:scale-95",
                isLight
                  ? "bg-amber-100/70 border-amber-300/80 text-amber-900 hover:bg-amber-100"
                  : "bg-neutral-800/90 border-neutral-700/80 text-amber-400 hover:bg-neutral-800"
              )}
            >
              {isLight ? <MoonIcon className="w-4 h-4 text-stone-700" /> : <SunIcon className="w-4 h-4 text-amber-400" />}
            </button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleCallWaiter}
              className={cn(
                "h-9 px-3 text-xs font-bold shadow-sm active:scale-95 transition-all",
                isLight
                  ? "bg-white border-stone-300 text-stone-800 hover:text-amber-800 hover:border-amber-400"
                  : "bg-neutral-800/90 border-neutral-700/80 text-neutral-200 hover:text-amber-400 hover:border-amber-500/50 hover:bg-neutral-800"
              )}
            >
              <BellRingIcon className="w-3.5 h-3.5 mr-1.5 text-amber-500" />
              Mesero
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleAskBill}
              className={cn(
                "h-9 px-3 text-xs font-bold shadow-sm active:scale-95 transition-all",
                isLight
                  ? "bg-white border-stone-300 text-stone-800 hover:text-emerald-700 hover:border-emerald-400"
                  : "bg-neutral-800/90 border-neutral-700/80 text-neutral-200 hover:text-emerald-400 hover:border-emerald-500/50 hover:bg-neutral-800"
              )}
            >
              <CreditCardIcon className="w-3.5 h-3.5 mr-1.5 text-emerald-500" />
              Cuenta
            </Button>
          </div>
        </div>

        {/* BUSCADOR MODERNO */}
        <div className="mt-3 relative">
          <SearchIcon className={cn("w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2", isLight ? "text-stone-400" : "text-neutral-400")} />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar platillos, bebidas, postres..."
            className={cn(
              "pl-10 pr-9 text-xs h-10 rounded-2xl transition-all shadow-inner",
              isLight
                ? "bg-white border-stone-300 text-stone-900 placeholder:text-stone-400 focus:border-amber-500 focus:ring-1 focus:ring-amber-500/20"
                : "bg-neutral-950/60 border-neutral-800/90 text-neutral-100 placeholder:text-neutral-500 focus:border-amber-500 focus:ring-1 focus:ring-amber-500/30"
            )}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300"
            >
              <XIcon className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* CHIPS DE CATEGORÍA CON ICONOS */}
        <div className="mt-3 flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            onClick={() => setSelectedCategory("ALL")}
            className={cn(
              "px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5",
              selectedCategory === "ALL"
                ? "bg-amber-500 text-neutral-950 shadow-md shadow-amber-500/25 scale-[1.02]"
                : isLight
                ? "bg-white border border-stone-200 text-stone-700 hover:text-stone-900 hover:bg-stone-100"
                : "bg-neutral-800/80 border border-neutral-700/60 text-neutral-300 hover:text-white hover:bg-neutral-800"
            )}
          >
            <span>🍽️</span>
            <span>Todos ({menuItems.length})</span>
          </button>
          {categories.map((cat) => {
            const count = menuItems.filter((i) => i.categoryId === cat.id).length;
            const isSelected = selectedCategory === cat.id;
            const emoji = getCategoryEmoji(cat.name);
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5",
                  isSelected
                    ? "bg-amber-500 text-neutral-950 shadow-md shadow-amber-500/25 scale-[1.02]"
                    : isLight
                    ? "bg-white border border-stone-200 text-stone-700 hover:text-stone-900 hover:bg-stone-100"
                    : "bg-neutral-800/80 border border-neutral-700/60 text-neutral-300 hover:text-white hover:bg-neutral-800"
                )}
              >
                <span>{emoji}</span>
                <span>{cat.name} ({count})</span>
              </button>
            );
          })}
        </div>

        {/* FILTROS RÁPIDOS GASTRONÓMICOS: solo los que tienen platillos */}
        {dietaryOptions.length > 0 && (
          <div
            className={cn(
              "mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t",
              isLight ? "border-stone-200" : "border-neutral-800/50"
            )}
          >
            <span className={cn("text-[10px] font-black uppercase tracking-wider pl-0.5", isLight ? "text-stone-500" : "text-neutral-500")}>
              Filtro rápido:
            </span>
            {[{ id: "ALL" as const, label: "Todos", icon: "✨" }, ...dietaryOptions].map((f) => (
              <button
                key={f.id}
                aria-pressed={activeDietaryFilter === f.id}
                onClick={() => setDietaryFilter(f.id)}
                className={cn(
                  "px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all flex items-center gap-1",
                  activeDietaryFilter === f.id
                    ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/50 shadow-xs font-black"
                    : isLight
                    ? "bg-white text-stone-600 border border-stone-200 hover:text-stone-900"
                    : "bg-neutral-900/60 text-neutral-400 border border-neutral-800 hover:text-neutral-200"
                )}
              >
                <span>{f.icon}</span>
                <span>{f.label}</span>
              </button>
            ))}
          </div>
        )}
      </header>

      {/* ESTADO DE ORDEN ACTIVA EN COCINA */}
      {activeOrder && activeOrder.items.length > 0 && (activeOrder.status === "SENT" || activeOrder.status === "READY") && (() => {
        const allDelivered = activeOrder.items.every((it) => it.kitchenStatus === "DELIVERED");
        const isReady = activeOrder.status === "READY" && !allDelivered;

        return (
          <div
            className={cn(
              "mx-4 mt-4 p-4 rounded-3xl border transition-all shadow-lg",
              allDelivered
                ? "bg-gradient-to-r from-emerald-500/20 via-teal-600/10 to-neutral-900 border-emerald-500/40"
                : isReady
                ? "bg-gradient-to-r from-emerald-500/20 via-emerald-600/10 to-neutral-900 border-emerald-500/40"
                : "bg-gradient-to-r from-amber-500/15 via-emerald-500/10 to-neutral-900 border-amber-500/30",
            )}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-2.5 w-2.5 relative">
                  <span
                    className={cn(
                      "animate-ping absolute inline-flex h-full w-full rounded-full opacity-75",
                      allDelivered
                        ? "hidden"
                        : isReady
                        ? "bg-emerald-400"
                        : "bg-amber-400",
                    )}
                  ></span>
                  <span
                    className={cn(
                      "relative inline-flex rounded-full h-2.5 w-2.5",
                      allDelivered
                        ? "bg-emerald-500"
                        : isReady
                        ? "bg-emerald-500"
                        : "bg-amber-500",
                    )}
                  ></span>
                </span>
                <span
                  className={cn(
                    "text-xs font-extrabold uppercase tracking-wide",
                    allDelivered
                      ? "text-emerald-400"
                      : isReady
                      ? "text-emerald-400"
                      : "text-amber-400",
                  )}
                >
                  {allDelivered
                    ? "¡Pedido Entregado!"
                    : isReady
                    ? "¡Pedido Listo!"
                    : "En Preparación"}
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-neutral-400">
                {activeOrder.folio}
              </span>
            </div>

            <p className="text-sm font-semibold text-neutral-200 mt-1.5 flex items-center gap-1.5">
              {allDelivered ? (
                <>
                  <span>✅</span>
                  <span>¡Buen provecho! Tu pedido ya fue entregado en tu mesa.</span>
                </>
              ) : isReady ? (
                <>
                  <span>🍽️</span>
                  <span>¡Tu pedido está listo! El mesero lo está llevando a tu mesa.</span>
                </>
              ) : (
                <>
                  <span>🍳</span>
                  <span>Tu pedido está siendo preparado por cocina</span>
                </>
              )}
            </p>
            <p className="text-xs text-neutral-400 mt-0.5">
              {allDelivered
                ? "Si deseas ordenar algo más o pedir tu cuenta, puedes hacerlo desde aquí."
                : `${activeOrder.items.length} ${
                    activeOrder.items.length === 1 ? "producto ordenado" : "productos ordenados"
                  } a la Mesa ${tableNumber}.`}
            </p>
          </div>
        );
      })()}

      {/* PLATILLO DESTACADO ("ESPECIAL DE LA CASA") */}
      {featuredItem && !isLoadingCatalog && (
        <section className="mx-4 mt-4">
          <div
            onClick={() => handleOpenDetail(featuredItem)}
            className={cn(
              "group relative overflow-hidden rounded-3xl border p-4 shadow-xl cursor-pointer transition-all",
              isLight
                ? "bg-gradient-to-r from-amber-100/70 via-stone-50 to-white border-amber-300/80 hover:border-amber-400 shadow-stone-200/50"
                : "bg-gradient-to-r from-amber-950/40 via-neutral-900 to-neutral-900 border-amber-500/30 hover:border-amber-500/60"
            )}
          >
            <div className="flex flex-col sm:flex-row gap-4 items-center">
              <div className="relative w-full sm:w-44 h-36 sm:h-32 flex-shrink-0 rounded-2xl overflow-hidden bg-neutral-800 shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getFoodVisual(featuredItem.name, featuredItem.categoryName).image}
                  alt={featuredItem.name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                <Badge className="absolute top-2 left-2 bg-amber-500 text-neutral-950 font-black text-[10px] px-2 py-0.5 border-none shadow-md flex items-center gap-1">
                  <StarIcon className="w-3 h-3 fill-current" /> Recomendación
                </Badge>
              </div>

              <div className="flex-1 w-full flex flex-col justify-between">
                <div>
                  <h3
                    className={cn(
                      "text-base sm:text-lg font-black leading-snug transition-colors",
                      isLight ? "text-stone-900 group-hover:text-amber-800" : "text-white group-hover:text-amber-300"
                    )}
                  >
                    {featuredItem.name}
                  </h3>
                  <p className={cn("text-xs mt-1 line-clamp-2 leading-relaxed", isLight ? "text-stone-600" : "text-neutral-300")}>
                    {featuredItem.description || "Deliciosa receta artesanal preparada con ingredientes frescos del día."}
                  </p>
                </div>

                <div
                  className={cn(
                    "mt-3 flex items-center justify-between gap-2 pt-2 border-t",
                    isLight ? "border-stone-200" : "border-neutral-800/80"
                  )}
                >
                  <span className={cn("text-lg font-black", isLight ? "text-amber-800" : "text-amber-400")}>
                    ${featuredItem.price.toFixed(2)} <span className={cn("text-xs font-normal", isLight ? "text-stone-500" : "text-neutral-400")}>MXN</span>
                  </span>

                  {(() => {
                    const inCart = cart.find((l) => l.item.id === featuredItem.id);
                    const qty = inCart ? inCart.quantity : 0;
                    return qty === 0 ? (
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddToCart(featuredItem);
                        }}
                        className="h-8 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-xs shadow-md shadow-amber-500/20 active:scale-95 transition-all"
                      >
                        <PlusIcon className="w-3.5 h-3.5 mr-1" /> Agregar
                      </Button>
                    ) : (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={cn(
                          "flex items-center gap-2 p-1 rounded-xl border shadow-md",
                          isLight ? "bg-stone-100 border-amber-500/40" : "bg-neutral-950 border-amber-500/50"
                        )}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDecrement(featuredItem.id);
                          }}
                          className={cn(
                            "w-6 h-6 flex items-center justify-center rounded-lg active:scale-90",
                            isLight ? "bg-stone-200 text-stone-800 hover:bg-stone-300" : "bg-neutral-800 hover:bg-neutral-700 text-neutral-200"
                          )}
                        >
                          <MinusIcon className="w-3 h-3" />
                        </button>
                        <span className={cn("text-xs font-black px-1.5", isLight ? "text-amber-800" : "text-amber-400")}>{qty}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(featuredItem);
                          }}
                          className="w-6 h-6 flex items-center justify-center rounded-lg bg-amber-500 text-neutral-950 font-black active:scale-90"
                        >
                          <PlusIcon className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* LISTADO DE PLATILLOS (GRID ADAPTATIVO: 1 COL EN MÓVIL, 2 COLS EN TABLET) */}
      <main className="p-4">
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className={cn("text-xs font-black uppercase tracking-wider flex items-center gap-1.5", isLight ? "text-stone-500" : "text-neutral-400")}>
            <span>{selectedCategory === "ALL" ? "Menú Completo" : "Platillos Disponibles"}</span>
            <span className={isLight ? "text-stone-400" : "text-neutral-600"}>•</span>
            <span className={cn("font-mono font-bold", isLight ? "text-amber-700" : "text-amber-400/90")}>{filteredItems.length} opciones</span>
          </h2>
        </div>

        {isLoadingCatalog ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className={cn(
                  "p-3.5 rounded-3xl border animate-pulse flex gap-3.5 items-center",
                  isLight ? "bg-stone-100 border-stone-200" : "bg-neutral-900/40 border-neutral-800/60"
                )}
              >
                <div className="flex-1 space-y-2.5">
                  <div className={cn("h-4 rounded-lg w-2/3", isLight ? "bg-stone-200" : "bg-neutral-800")} />
                  <div className={cn("h-3 rounded-lg w-5/6", isLight ? "bg-stone-200/70" : "bg-neutral-800/60")} />
                  <div className={cn("h-5 rounded-lg w-20", isLight ? "bg-stone-200/50" : "bg-neutral-800/40")} />
                </div>
                <div className={cn("w-24 h-24 rounded-2xl flex-shrink-0", isLight ? "bg-stone-200" : "bg-neutral-800/70")} />
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div
            className={cn(
              "text-center py-16 rounded-3xl border",
              isLight ? "bg-white border-stone-200 text-stone-500" : "bg-neutral-900/30 border-neutral-900 text-neutral-500"
            )}
          >
            <UtensilsCrossedIcon className={cn("w-12 h-12 mx-auto mb-2 stroke-[1.5]", isLight ? "text-stone-400" : "text-neutral-600")} />
            <p className={cn("text-sm font-semibold", isLight ? "text-stone-800" : "text-neutral-300")}>No encontramos platillos disponibles</p>
            <p className={cn("text-xs mt-0.5", isLight ? "text-stone-500" : "text-neutral-500")}>Intenta con otra búsqueda o selecciona otra categoría.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredItems.map((item) => {
              const inCart = cart.find((l) => l.item.id === item.id);
              const qty = inCart ? inCart.quantity : 0;
              const visual = getFoodVisual(item.name, item.categoryName);

              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenDetail(item)}
                  className={cn(
                    "group relative p-3.5 rounded-3xl border transition-all duration-200 flex gap-3.5 items-stretch cursor-pointer",
                    isLight
                      ? "bg-white border-stone-200/90 hover:border-amber-400/80 shadow-sm hover:shadow-md hover:shadow-stone-200"
                      : "bg-gradient-to-br from-neutral-900/90 to-neutral-900/50 border-neutral-800/80 hover:border-amber-500/40 shadow-md hover:shadow-xl hover:shadow-black/50"
                  )}
                >
                  {/* COLUMNA DETALLES */}
                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3
                          className={cn(
                            "text-sm sm:text-base font-extrabold transition-colors leading-tight",
                            isLight
                              ? "text-stone-900 group-hover:text-amber-800"
                              : "text-white group-hover:text-amber-300"
                          )}
                        >
                          {item.name}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 mt-1 flex-wrap">
                        {item.popular && (
                          <Badge className="bg-amber-500/20 text-amber-500 border-none px-1.5 py-0 text-[10px] font-bold flex items-center gap-0.5">
                            <SparklesIcon className="w-2.5 h-2.5" /> Popular
                          </Badge>
                        )}
                        {item.spicy && (
                          <Badge className="bg-red-500/20 text-red-500 border-none px-1.5 py-0 text-[10px] font-bold flex items-center gap-0.5">
                            <FlameIcon className="w-2.5 h-2.5" /> Picante
                          </Badge>
                        )}
                        {item.vegetarian && (
                          <Badge className="bg-emerald-500/20 text-emerald-600 border-none px-1.5 py-0 text-[10px] font-bold flex items-center gap-0.5">
                            <span aria-hidden>🌱</span> Vegetariano
                          </Badge>
                        )}
                        {visual.badge && !item.popular && (
                          <span
                            className={cn(
                              "text-[10px] px-1.5 py-0.5 rounded-md font-medium",
                              isLight ? "bg-stone-100 text-stone-600 border border-stone-200" : "text-neutral-400 bg-neutral-800/70"
                            )}
                          >
                            {visual.badge}
                          </span>
                        )}
                        {visual.prepTime && (
                          <span
                            className={cn(
                              "text-[10px] px-1.5 py-0.5 rounded-md font-medium border",
                              isLight ? "bg-stone-100 text-stone-600 border-stone-200" : "text-neutral-400 bg-neutral-900/80 border-neutral-800"
                            )}
                          >
                            ⏱️ {visual.prepTime}
                          </span>
                        )}
                      </div>

                      <p
                        className={cn(
                          "text-xs mt-1.5 line-clamp-2 leading-relaxed",
                          isLight ? "text-stone-600" : "text-neutral-400"
                        )}
                      >
                        {item.description || "Ingredientes seleccionados, preparado al momento para tu mesa."}
                      </p>
                    </div>

                    <div
                      className={cn(
                        "mt-3 pt-2 border-t flex items-center justify-between",
                        isLight ? "border-stone-200" : "border-neutral-800/60"
                      )}
                    >
                      <span
                        className={cn(
                          "text-base font-black",
                          isLight ? "text-amber-800" : "text-amber-400"
                        )}
                      >
                        ${item.price.toFixed(2)}
                      </span>

                      {qty === 0 ? (
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                          }}
                          className="h-8 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-xs shadow-md shadow-amber-500/20 active:scale-90 transition-all flex items-center gap-1"
                        >
                          <PlusIcon className="w-3.5 h-3.5" /> Agregar
                        </Button>
                      ) : (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={cn(
                            "flex items-center gap-2 p-1 rounded-xl border shadow-md",
                            isLight ? "bg-stone-100 border-amber-500/40" : "bg-neutral-950 border-amber-500/50"
                          )}
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDecrement(item.id);
                            }}
                            className={cn(
                              "w-6 h-6 flex items-center justify-center rounded-lg active:scale-90 font-bold",
                              isLight ? "bg-stone-200 hover:bg-stone-300 text-stone-800" : "bg-neutral-800 hover:bg-neutral-700 text-neutral-200"
                            )}
                          >
                            <MinusIcon className="w-3 h-3" />
                          </button>
                          <span
                            className={cn(
                              "text-xs font-black px-1",
                              isLight ? "text-amber-800" : "text-amber-400"
                            )}
                          >
                            {qty}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddToCart(item);
                            }}
                            className="w-6 h-6 flex items-center justify-center rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 active:scale-90 font-black"
                          >
                            <PlusIcon className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* COLUMNA FOTOGRAFÍA GASTRONÓMICA */}
                  <div
                    className={cn(
                      "relative w-24 h-24 sm:w-28 sm:h-28 flex-shrink-0 rounded-2xl overflow-hidden border shadow-md self-center",
                      isLight ? "bg-stone-100 border-stone-200" : "bg-neutral-800 border-neutral-700/60"
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={visual.image}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
                    <span className="absolute bottom-1 right-1 text-sm filter drop-shadow">
                      {visual.emoji}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* BARRA FLOTANTE DE COMANDA (GLASSMORPHISM) */}
      {cartTotalItems > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-4 max-w-4xl mx-auto z-40 bg-gradient-to-t from-neutral-950 via-neutral-950/90 to-transparent">
          <button
            onClick={() => setIsCartOpen(true)}
            className="w-full bg-gradient-to-r from-amber-500 via-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-black p-4 rounded-2xl shadow-2xl shadow-amber-500/30 flex items-center justify-between active:scale-[0.98] transition-all border border-amber-400/40"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex items-center justify-center w-7 h-7 rounded-full bg-neutral-950 text-amber-400 text-xs font-black shadow-inner">
                {cartTotalItems}
              </span>
              <span className="text-sm font-black text-neutral-950 tracking-tight">
                Ver comanda de la Mesa {tableNumber}
              </span>
            </div>

            <div className="flex items-center gap-2 text-sm font-black">
              <span>${cartTotalAmount.toFixed(2)} MXN</span>
              <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
            </div>
          </button>
        </div>
      )}

      {/* MODAL / DRAWER DE REVISIÓN DE COMANDA */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-neutral-950/80 backdrop-blur-md flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4">
          <div
            className={cn(
              "border-t sm:border rounded-t-3xl sm:rounded-3xl p-5 max-w-lg w-full mx-auto max-h-[85vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200",
              isLight ? "bg-white border-stone-200 text-stone-900" : "bg-neutral-900 border-neutral-800 text-neutral-100"
            )}
          >
            <div className={cn("flex items-center justify-between pb-3 border-b", isLight ? "border-stone-200" : "border-neutral-800")}>
              <div>
                <h2 className={cn("text-base font-bold flex items-center gap-2", isLight ? "text-stone-900" : "text-neutral-100")}>
                  <ShoppingBagIcon className="w-4 h-4 text-amber-500" />
                  Comanda de Mesa {tableNumber}
                </h2>
                <p className={cn("text-xs", isLight ? "text-stone-500" : "text-neutral-400")}>
                  Revisa tus platillos antes de mandarlos a preparación
                </p>
              </div>
              <button
                onClick={() => setIsCartOpen(false)}
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center transition-colors",
                  isLight ? "bg-stone-100 hover:bg-stone-200 text-stone-600" : "bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-neutral-100"
                )}
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-3">
              {cart.map((line) => {
                const visual = getFoodVisual(line.item.name, line.item.categoryName);
                return (
                  <div
                    key={line.item.id}
                    className={cn(
                      "p-3 rounded-2xl border flex flex-col gap-2 shadow-sm",
                      isLight ? "bg-stone-50 border-stone-200" : "bg-neutral-950/70 border-neutral-800/80"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-neutral-800 flex-shrink-0 border border-neutral-700/50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={visual.image} alt={line.item.name} className="w-full h-full object-cover" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <h4 className={cn("text-xs font-bold truncate", isLight ? "text-stone-800" : "text-neutral-200")}>
                          {line.item.name}
                        </h4>
                        <span className={cn("text-xs font-black", isLight ? "text-amber-800" : "text-amber-400")}>
                          ${(line.item.price * line.quantity).toFixed(2)}
                        </span>
                      </div>

                      <div className={cn("flex items-center gap-1.5 p-1 rounded-xl border", isLight ? "bg-white border-stone-200" : "bg-neutral-900 border-neutral-800")}>
                        <button
                          onClick={() => handleDecrement(line.item.id)}
                          className={cn("w-6 h-6 flex items-center justify-center rounded-lg active:scale-90", isLight ? "bg-stone-200 text-stone-800" : "bg-neutral-800 text-neutral-200")}
                        >
                          <MinusIcon className="w-3 h-3" />
                        </button>
                        <span className="text-xs font-bold px-1.5">
                          {line.quantity}
                        </span>
                        <button
                          onClick={() => handleAddToCart(line.item)}
                          className="w-6 h-6 flex items-center justify-center rounded-lg bg-amber-500 text-neutral-950 font-bold active:scale-90"
                        >
                          <PlusIcon className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <input
                        type="text"
                        placeholder="Notas para cocina (ej. sin cebolla, salsa aparte)..."
                        value={line.notes || ""}
                        onChange={(e) =>
                          handleUpdateNotes(line.item.id, e.target.value)
                        }
                        className={cn(
                          "w-full text-[11px] border rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-amber-500",
                          isLight ? "bg-white border-stone-200 text-stone-900 placeholder:text-stone-400" : "bg-neutral-900 border-neutral-800 text-neutral-300 placeholder:text-neutral-600"
                        )}
                      />
                    </div>
                  </div>
                );
              })}

              {/* SUGERENCIAS COMPLEMENTARIAS ANTES DE ENVIAR A COCINA (UPSELLING) */}
              {(() => {
                const hasDrink = cart.some((l) => {
                  const t = classifyFoodType(l.item.name, l.item.categoryName);
                  return t === "DRINK_COLD" || t === "COFFEE" || t === "ALCOHOL";
                });
                const hasDessert = cart.some((l) => classifyFoodType(l.item.name, l.item.categoryName) === "DESSERT");

                const missingType = !hasDrink ? "DRINK_COLD" : !hasDessert ? "DESSERT" : null;
                if (!missingType) return null;

                const suggestions = menuItems
                  .filter((it) => classifyFoodType(it.name, it.categoryName) === missingType && !cart.some((c) => c.item.id === it.id))
                  .slice(0, 2);

                if (suggestions.length === 0) return null;

                return (
                  <div className={cn("p-2.5 rounded-2xl border space-y-1.5 my-2", isLight ? "bg-amber-50/80 border-amber-200" : "bg-amber-500/10 border-amber-500/20")}>
                    <p className={cn("text-xs font-black flex items-center gap-1", isLight ? "text-amber-900" : "text-amber-300")}>
                      <span>💡</span>
                      <span>{!hasDrink ? "¿Deseas agregar una bebida a tu orden?" : "¿Se te antoja un postre para cerrar?"}</span>
                    </p>
                    <div className="flex gap-2">
                      {suggestions.map((sug) => {
                        const sugVis = getFoodVisual(sug.name, sug.categoryName);
                        return (
                          <button
                            key={sug.id}
                            type="button"
                            onClick={() => handleAddToCart(sug)}
                            className={cn(
                              "flex-1 p-2 rounded-xl border flex items-center gap-2 text-left active:scale-95 transition-all",
                              isLight ? "bg-white border-amber-200 hover:border-amber-400 shadow-xs" : "bg-neutral-900 border-neutral-800 hover:border-amber-500/50"
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={sugVis.image} alt={sug.name} className="w-8 h-8 rounded-lg object-cover flex-shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className={cn("text-[11px] font-bold truncate", isLight ? "text-stone-800" : "text-neutral-200")}>{sug.name}</p>
                              <span className="text-[10px] font-black text-amber-500">+${sug.price} MXN</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className={cn("pt-3 border-t space-y-3", isLight ? "border-stone-200" : "border-neutral-800")}>
              <div className="flex items-center justify-between text-sm">
                <span className={cn("font-medium", isLight ? "text-stone-500" : "text-neutral-400")}>Total de la orden:</span>
                <span className={cn("text-lg font-black", isLight ? "text-amber-800" : "text-amber-400")}>
                  ${cartTotalAmount.toFixed(2)} MXN
                </span>
              </div>

              <Button
                onClick={handleSendOrder}
                className="w-full h-12 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-sm rounded-2xl shadow-lg shadow-amber-500/20 active:scale-95 transition-all"
              >
                🍳 Enviar Pedido a Cocina
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL / DRAWER DE CUENTA Y PAGO MERCADO PAGO */}
      {isBillOpen && (
        <div className="fixed inset-0 z-50 bg-neutral-950/80 backdrop-blur-md flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4">
          <div
            className={cn(
              "border-t sm:border rounded-t-3xl sm:rounded-3xl p-5 max-w-lg w-full mx-auto max-h-[85vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200",
              isLight ? "bg-white border-stone-200 text-stone-900" : "bg-neutral-900 border-neutral-800 text-neutral-100"
            )}
          >
            <div className={cn("flex items-center justify-between pb-3 border-b", isLight ? "border-stone-200" : "border-neutral-800")}>
              <div>
                <h2 className={cn("text-base font-bold flex items-center gap-2", isLight ? "text-stone-900" : "text-neutral-100")}>
                  <CreditCardIcon className="w-4 h-4 text-[#009ee3]" />
                  Cuenta de Mesa {tableNumber}
                </h2>
                <p className={cn("text-xs", isLight ? "text-stone-500" : "text-neutral-400")}>
                  {tableOrderData ? `Comanda ${tableOrderData.folio}` : "Revisión de consumo"}
                </p>
              </div>
              <button
                onClick={() => setIsBillOpen(false)}
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center transition-colors",
                  isLight ? "bg-stone-100 hover:bg-stone-200 text-stone-600" : "bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-neutral-100"
                )}
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-3">
              {loadingBill ? (
                <div className={cn("py-12 text-center text-sm", isLight ? "text-stone-500" : "text-neutral-400")}>
                  Consultando cuenta de la mesa...
                </div>
              ) : !tableOrderData || tableOrderData.items.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className={cn("text-sm font-semibold", isLight ? "text-stone-800" : "text-neutral-300")}>
                    No hay comanda activa para esta mesa
                  </p>
                  <p className={cn("text-xs max-w-xs mx-auto", isLight ? "text-stone-500" : "text-neutral-500")}>
                    Selecciona platillos del menú y envíalos a cocina para iniciar tu cuenta.
                  </p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {tableOrderData.items.map((item) => (
                      <div
                        key={item.id}
                        className={cn(
                          "flex items-center justify-between p-2.5 rounded-xl border text-xs",
                          isLight ? "bg-stone-50 border-stone-200" : "bg-neutral-950/60 border-neutral-800/80"
                        )}
                      >
                        <div>
                          <p className={cn("font-bold", isLight ? "text-stone-800" : "text-neutral-200")}>
                            {item.quantity}× {item.productName}
                          </p>
                          {item.notes && (
                            <p className={cn("text-[10px] italic", isLight ? "text-stone-500" : "text-neutral-400")}>
                              Nota: {item.notes}
                            </p>
                          )}
                        </div>
                        <span className={cn("font-extrabold", isLight ? "text-stone-900" : "text-neutral-100")}>
                          ${(item.unitPrice * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* SELECCIÓN DE PROPINA */}
                  <div className="pt-2">
                    <p className={cn("text-xs mb-1.5 font-medium", isLight ? "text-stone-600" : "text-neutral-400")}>
                      Agregar propina voluntaria:
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[0, 10, 15, 20].map((pct) => (
                        <button
                          key={pct}
                          onClick={() => setBillTipPercent(pct)}
                          className={cn(
                            "py-2 rounded-xl text-xs font-bold border transition-all",
                            billTipPercent === pct
                              ? "bg-[#009ee3]/10 border-[#009ee3] text-[#009ee3]"
                              : isLight
                              ? "bg-stone-50 border-stone-200 text-stone-700 hover:border-stone-400"
                              : "bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700"
                          )}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {tableOrderData && tableOrderData.items.length > 0 && (
              <div className={cn("pt-3 border-t space-y-3", isLight ? "border-stone-200" : "border-neutral-800")}>
                <div className="space-y-1 text-xs">
                  <div className={cn("flex justify-between", isLight ? "text-stone-600" : "text-neutral-400")}>
                    <span>Subtotal:</span>
                    <span>${tableOrderData.total.toFixed(2)} MXN</span>
                  </div>
                  <div className={cn("flex justify-between", isLight ? "text-stone-600" : "text-neutral-400")}>
                    <span>Propina ({billTipPercent}%):</span>
                    <span>
                      ${((tableOrderData.total * billTipPercent) / 100).toFixed(2)} MXN
                    </span>
                  </div>
                  <div className={cn("flex justify-between text-sm font-bold pt-1 border-t", isLight ? "border-stone-200 text-stone-900" : "border-neutral-800/60 text-neutral-100")}>
                    <span>Total con propina:</span>
                    <span className="text-[#009ee3] font-black">
                      ${(tableOrderData.total * (1 + billTipPercent / 100)).toFixed(2)} MXN
                    </span>
                  </div>
                </div>

                <Button
                  onClick={() => setIsMpModalOpen(true)}
                  className="w-full h-12 bg-[#009ee3] hover:bg-[#009ee3]/90 text-white font-extrabold text-sm rounded-2xl shadow-lg shadow-[#009ee3]/20 active:scale-95 transition-all gap-2"
                >
                  <CreditCardIcon className="w-4 h-4" />
                  Pagar con Mercado Pago
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE QR MERCADO PAGO */}
      <MercadoPagoQrModal
        orderId={tableOrderData?.id || ""}
        tipPercent={billTipPercent}
        isOpen={isMpModalOpen}
        onClose={() => setIsMpModalOpen(false)}
        onPaid={() => {
          setActiveOrder(null);
          setTableOrderData(null);
          setIsBillOpen(false);
          toast.success("¡Tu comanda fue cobrada con Mercado Pago con éxito!");
        }}
        publicSlug={slug}
        publicTableNumber={tableNumber}
      />

      {/* MODAL / SHEET DE DETALLE DE PLATILLO (QUICK VIEW CULINARIO) */}
      {selectedDetailItem && (() => {
        const visual = getFoodVisual(selectedDetailItem.name, selectedDetailItem.categoryName);
        const pairings = getSmartPairings(selectedDetailItem, menuItems, cart.map((c) => c.item.id));
        return (
          <div className="fixed inset-0 z-50 bg-neutral-950/80 backdrop-blur-md flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4">
            <div
              className={cn(
                "border-t sm:border rounded-t-3xl sm:rounded-3xl max-w-lg w-full mx-auto max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom duration-200",
                isLight ? "bg-white border-stone-200 text-stone-900" : "bg-neutral-900 border-neutral-800 text-neutral-100"
              )}
            >
              {/* IMAGEN DE ALTA DEFINICIÓN DEL PLATILLO */}
              <div className="relative h-56 sm:h-64 w-full bg-neutral-950 flex-shrink-0 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={visual.image}
                  alt={selectedDetailItem.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/60" />
                
                <button
                  onClick={() => setSelectedDetailItem(null)}
                  className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-neutral-900/80 backdrop-blur border border-neutral-700/60 flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
                >
                  <XIcon className="w-4 h-4" />
                </button>

                <div className="absolute top-3.5 left-3.5 flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black px-2.5 py-1 rounded-full bg-amber-500 text-neutral-950 flex items-center gap-1 shadow-md">
                    <span>{visual.emoji}</span>
                    <span>{visual.badge || "Especialidad"}</span>
                  </span>
                  {visual.prepTime && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-neutral-900/80 backdrop-blur text-neutral-300 border border-neutral-700/60 flex items-center gap-1">
                      <span>⏱️</span>
                      <span>~{visual.prepTime}</span>
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3 left-4 right-4">
                  <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider">
                    {selectedDetailItem.categoryName}
                  </span>
                  <h3 className="text-xl sm:text-2xl font-black text-white leading-tight mt-0.5 drop-shadow">
                    {selectedDetailItem.name}
                  </h3>
                </div>
              </div>

              {/* CONTENIDO Y PERSONALIZACIÓN */}
              <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-4">
                <div className="flex items-center justify-between">
                  <span className={cn("text-2xl font-black", isLight ? "text-amber-800" : "text-amber-400")}>
                    ${selectedDetailItem.price.toFixed(2)} MXN
                  </span>
                  <div className="flex items-center gap-1.5">
                    {selectedDetailItem.popular && (
                      <span className="text-xs font-bold text-amber-500 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-lg flex items-center gap-1">
                        <SparklesIcon className="w-3 h-3" /> Popular
                      </span>
                    )}
                    {selectedDetailItem.spicy && (
                      <span className="text-xs font-bold text-red-500 bg-red-500/15 border border-red-500/30 px-2 py-0.5 rounded-lg flex items-center gap-1">
                        <FlameIcon className="w-3 h-3" /> Picante
                      </span>
                    )}
                    {selectedDetailItem.vegetarian && (
                      <span className="text-xs font-bold text-emerald-600 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-lg flex items-center gap-1">
                        <span aria-hidden>🌱</span> Vegetariano
                      </span>
                    )}
                  </div>
                </div>

                <p className={cn("text-sm leading-relaxed", isLight ? "text-stone-600" : "text-neutral-300")}>
                  {selectedDetailItem.description || "Elaborado con ingredientes frescos de la más alta calidad, preparado al momento para garantizar el mejor sabor y temperatura."}
                </p>

                {/* NOTAS SUGERIDAS RÁPIDAS (1 TAP) */}
                {visual.suggestedNotes && visual.suggestedNotes.length > 0 && (
                  <div className="space-y-1.5">
                    <label className={cn("text-xs font-bold flex items-center gap-1.5", isLight ? "text-stone-700" : "text-neutral-300")}>
                      <span>✨</span>
                      <span>Personalización rápida (toca para agregar nota):</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {visual.suggestedNotes.map((note) => {
                        const isIncluded = detailNotes.toLowerCase().includes(note.toLowerCase());
                        return (
                          <button
                            key={note}
                            type="button"
                            onClick={() => {
                              if (isIncluded) {
                                const cleaned = detailNotes
                                  .split(",")
                                  .map((n) => n.trim())
                                  .filter((n) => n.toLowerCase() !== note.toLowerCase())
                                  .join(", ");
                                setDetailNotes(cleaned);
                              } else {
                                const updated = detailNotes.trim()
                                  ? `${detailNotes.trim()}, ${note}`
                                  : note;
                                setDetailNotes(updated);
                              }
                            }}
                            className={cn(
                              "text-xs px-2.5 py-1 rounded-xl border transition-all flex items-center gap-1 font-medium",
                              isIncluded
                                ? "bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300 font-bold scale-[1.02]"
                                : isLight
                                ? "bg-stone-100 border-stone-200 text-stone-600 hover:text-stone-900"
                                : "bg-neutral-950/70 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:border-neutral-700"
                            )}
                          >
                            <span>{isIncluded ? "✓" : "+"}</span>
                            <span>{note}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* CAMPO LIBRE DE NOTA PARA COCINA */}
                <div className="space-y-1.5">
                  <label className={cn("text-xs font-bold flex items-center gap-1.5", isLight ? "text-stone-700" : "text-neutral-300")}>
                    <span>📝</span>
                    <span>Instrucciones especiales para cocina (opcional):</span>
                  </label>
                  <input
                    type="text"
                    value={detailNotes}
                    onChange={(e) => setDetailNotes(e.target.value)}
                    placeholder="Ej. salsa aparte, término medio, etc."
                    className={cn(
                      "w-full text-xs border rounded-xl px-3 py-2 focus:outline-none focus:border-amber-500",
                      isLight ? "bg-stone-50 border-stone-200 text-stone-900 placeholder:text-stone-400" : "bg-neutral-950 border-neutral-800 text-neutral-100 placeholder:text-neutral-600"
                    )}
                  />
                </div>

                {/* MARIDAJE / ACOMPAÑAMIENTO RECOMENDADO (UPSELLING) */}
                {pairings.items.length > 0 && (
                  <div className={cn("pt-3 border-t space-y-2", isLight ? "border-stone-200" : "border-neutral-800")}>
                    <div>
                      <h4 className={cn("text-xs font-black flex items-center gap-1.5", isLight ? "text-stone-900" : "text-neutral-200")}>
                        {pairings.title}
                      </h4>
                      <p className={cn("text-[11px]", isLight ? "text-stone-500" : "text-neutral-400")}>
                        {pairings.subtitle}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {pairings.items.map((suggested) => {
                        const sugVisual = getFoodVisual(suggested.name, suggested.categoryName);
                        const sugInCart = cart.some((l) => l.item.id === suggested.id);
                        return (
                          <div
                            key={suggested.id}
                            className={cn(
                              "p-2 rounded-2xl border flex flex-col justify-between text-left transition-all",
                              isLight
                                ? "bg-stone-50 border-stone-200 hover:border-amber-400"
                                : "bg-neutral-950/80 border-neutral-800 hover:border-amber-500/40"
                            )}
                          >
                            <div className="relative w-full h-14 rounded-xl overflow-hidden bg-neutral-800 mb-1.5 flex-shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={sugVisual.image} alt={suggested.name} className="w-full h-full object-cover" />
                              <span className="absolute bottom-0.5 right-1 text-xs filter drop-shadow">{sugVisual.emoji}</span>
                            </div>
                            <p className={cn("text-[11px] font-bold line-clamp-1", isLight ? "text-stone-800" : "text-neutral-200")}>
                              {suggested.name}
                            </p>
                            <div className="mt-1 flex items-center justify-between">
                              <span className={cn("text-[11px] font-black", isLight ? "text-amber-800" : "text-amber-400")}>
                                ${suggested.price.toFixed(0)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddToCart(suggested)}
                                className={cn(
                                  "text-[10px] font-extrabold px-1.5 py-0.5 rounded-lg active:scale-95 transition-all",
                                  sugInCart
                                    ? "bg-emerald-500 text-neutral-950"
                                    : "bg-amber-500 hover:bg-amber-400 text-neutral-950"
                                )}
                              >
                                {sugInCart ? "✓ Listo" : "+ Agregar"}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* PIE CON STEPPER Y BOTÓN AGREGAR */}
              <div className={cn("p-4 border-t flex items-center gap-3", isLight ? "bg-stone-50 border-stone-200" : "bg-neutral-950 border-neutral-800")}>
                <div className={cn("flex items-center gap-2 p-1.5 rounded-2xl border", isLight ? "bg-white border-stone-200" : "bg-neutral-900 border-neutral-800")}>
                  <button
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    className={cn("w-8 h-8 flex items-center justify-center rounded-xl active:scale-90 font-bold", isLight ? "bg-stone-200 text-stone-800" : "bg-neutral-800 hover:bg-neutral-700 text-neutral-200")}
                  >
                    <MinusIcon className="w-4 h-4" />
                  </button>
                  <span className={cn("text-sm font-black px-2 min-w-[24px] text-center", isLight ? "text-amber-800" : "text-amber-400")}>
                    {detailQty}
                  </span>
                  <button
                    onClick={() => setDetailQty((q) => Math.min(99, q + 1))}
                    className="w-8 h-8 flex items-center justify-center rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 active:scale-90 font-black"
                  >
                    <PlusIcon className="w-4 h-4" />
                  </button>
                </div>

                <Button
                  onClick={handleAddDetailToCart}
                  className="flex-1 h-12 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-sm rounded-2xl shadow-lg shadow-amber-500/25 active:scale-95 transition-all flex items-center justify-between px-4"
                >
                  <span>Agregar a la orden</span>
                  <span className="bg-neutral-950/20 px-2.5 py-1 rounded-xl text-xs font-black">
                    ${(selectedDetailItem.price * detailQty).toFixed(2)} MXN
                  </span>
                </Button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
