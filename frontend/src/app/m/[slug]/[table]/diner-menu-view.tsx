"use client";

import { useState, useMemo, useEffect } from "react";
import QRCode from "qrcode";
import {
  BellRingIcon,
  ClockIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  SearchIcon,
  PlusIcon,
  MinusIcon,
  ShoppingBagIcon,
  XIcon,
  FlameIcon,
  GiftIcon,
  SparklesIcon,
  UtensilsCrossedIcon,
  ChevronRightIcon,
  StarIcon,
  SunIcon,
  MoonIcon,
  TagIcon,
  WifiIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { LoyaltyCardModal } from "@/components/shared/loyalty-card-modal";
import { MercadoPagoQrModal } from "@/components/shared/mercadopago-qr-modal";
import { SeasonalBanner } from "@/components/shared/seasonal-banner";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { formatCurrency, getCurrencyConfig, parseTipPresets } from "@/lib/format";
import { MENU_COPY, localizedText, type MenuLanguage } from "@/lib/menu-i18n";
import {
  getTimeBasedGreeting,
  isCategoryAvailableNow,
} from "@/lib/menu-schedule";
import { resolveIdentity, identityStyle, monogramOf } from "@/lib/tenant-theme";
import { getFoodVisual, getCategoryEmoji } from "@/lib/food-images";
import { getSmartPairings, classifyFoodType } from "@/lib/food-pairings";
import type {
  CouponValidationResponse,
  CurrencyCode,
  KitchenItemStatus,
  OrderResponse,
  OrderStatus,
  ProductModifierGroup,
  SeasonalThemeId,
  SplitItemSelection,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export interface DinerMenuViewProps {
  slug: string;
  tableNumber: string;
  initialMenuItems?: MenuItem[];
  /** Permite fijar la hora en pruebas unitarias para validar menús por horario y saludo. */
  now?: Date;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryNameEn?: string | null;
  name: string;
  nameEn?: string | null;
  description: string;
  descriptionEn?: string | null;
  price: number;
  imageUrl?: string | null;
  originalPrice?: number | null;
  popular?: boolean;
  featured?: boolean;
  spicy?: boolean;
  vegetarian?: boolean;
  glutenFree?: boolean;
  isNew?: boolean;
  modifierGroups?: ProductModifierGroup[];
  soldOut?: boolean;
}

function getDiscountPercent(price: number, originalPrice?: number | null): number | null {
  if (originalPrice == null || !Number.isFinite(originalPrice) || originalPrice <= price) {
    return null;
  }
  const pct = Math.round(((originalPrice - price) / originalPrice) * 100);
  return pct >= 1 ? pct : null;
}

function resolveDishImage(item: Pick<MenuItem, "imageUrl">, fallbackImage: string): string {
  const custom = item.imageUrl?.trim();
  return custom ? custom : fallbackImage;
}

function handleDishImgError(fallbackImage: string) {
  return (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.dataset.fallbackApplied === "1") return;
    img.dataset.fallbackApplied = "1";
    img.src = fallbackImage;
  };
}

export interface SelectedCartModifier {
  optionId: string;
  groupName: string;
  optionName: string;
  priceDelta: number;
}

export interface CartItem {
  item: MenuItem;
  quantity: number;
  notes?: string;
  kitchenStatus?: KitchenItemStatus;
  selectedModifiers?: SelectedCartModifier[];
}

interface PublicCatalogApiResponse {
  restaurantName: string;
  slug: string;
  categories: {
    id: string;
    name: string;
    nameEn?: string | null;
    availableFrom?: string | null;
    availableUntil?: string | null;
  }[];
  products: {
    id: string;
    name: string;
    nameEn?: string | null;
    description: string;
    descriptionEn?: string | null;
    price: number;
    categoryId: string;
    imageUrl?: string | null;
    originalPrice?: number | null;
    featured?: boolean;
    spicy?: boolean;
    vegetarian?: boolean;
    glutenFree?: boolean;
    isNew?: boolean;
    modifierGroups?: ProductModifierGroup[];
    soldOut?: boolean;
  }[];
  brandHue?: number;
  brandChroma?: number;
  brandHueDark?: number;
  brandChromaDark?: number;
  themeMode?: "light" | "dark";
  displayFont?: "serif" | "grotesk" | "sans" | "playfair" | "outfit" | "cinzel";
  slogan?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  menuLayout?: "grid" | "editorial" | "bistro";
  cornerRadius?: "organic" | "classic" | "sharp";
  surfaceMood?: "neutral" | "warm_paper" | "obsidian";
  promoBannerText?: string | null;
  instagramHandle?: string | null;
  whatsappNumber?: string | null;
  wifiSsid?: string | null;
  wifiPassword?: string | null;
  timezone?: string | null;
  googleReviewsUrl?: string | null;
  currencyCode?: CurrencyCode | null;
  tipPresets?: string | null;
  seasonalTheme?: SeasonalThemeId | null;
  bilingualMenuEnabled?: boolean;
  loyaltyEnabled?: boolean;
  loyaltyStampsTarget?: number;
  loyaltyRewardTitle?: string;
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

export function DinerMenuView({ slug, tableNumber, initialMenuItems, now }: DinerMenuViewProps) {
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
  const [detailSelectedOptionIds, setDetailSelectedOptionIds] = useState<string[]>([]);
  const [billSplitMode, setBillSplitMode] = useState<"FULL" | "BY_ITEM">("FULL");
  const [billSplitQtyByItem, setBillSplitQtyByItem] = useState<Record<string, number>>({});
  const [menuLang, setMenuLang] = useState<MenuLanguage>("es");
  const [dietaryFilter, setDietaryFilter] = useState<
    "ALL" | "POPULAR" | "OFFERS" | "VEGETARIAN" | "SPICY" | "GLUTEN_FREE"
  >("ALL");
  const [themeMode, setThemeMode] = useState<"dark" | "light">("dark");
  const [catalogMeta, setCatalogMeta] = useState<PublicCatalogApiResponse | null>(null);
  const [isPromoDismissed, setIsPromoDismissed] = useState(false);
  const [showAllHours, setShowAllHours] = useState(false);
  const [clockTick, setClockTick] = useState<Date>(() => now ?? new Date());
  const [reviewsQrDataUrl, setReviewsQrDataUrl] = useState<string | null>(null);
  const [isLoyaltyOpen, setIsLoyaltyOpen] = useState<boolean>(false);
  const [billCouponInput, setBillCouponInput] = useState<string>("");
  const [appliedBillCoupon, setAppliedBillCoupon] = useState<CouponValidationResponse | null>(null);
  const [billCouponError, setBillCouponError] = useState<string | null>(null);
  const [validatingBillCoupon, setValidatingBillCoupon] = useState<boolean>(false);

  const identity = useMemo(() => resolveIdentity(catalogMeta ?? slug), [catalogMeta, slug]);
  const themeStyle = useMemo(() => identityStyle(identity), [identity]);
  const currencyConfig = useMemo(
    () => getCurrencyConfig(catalogMeta?.currencyCode ?? identity.currencyCode),
    [catalogMeta?.currencyCode, identity.currencyCode],
  );
  const tipOptions = useMemo(
    () => [0, ...parseTipPresets(catalogMeta?.tipPresets ?? identity.tipPresets)],
    [catalogMeta?.tipPresets, identity.tipPresets],
  );
  const formatPrice = (amount: number) => formatCurrency(amount, currencyConfig.code);
  const timeGreeting = useMemo(
    () => getTimeBasedGreeting(catalogMeta?.timezone, now ?? clockTick),
    [catalogMeta?.timezone, now, clockTick],
  );

  // Actualizar reloj cada minuto para menús dinámicos por horario
  useEffect(() => {
    if (now) return;
    const id = setInterval(() => setClockTick(new Date()), 60_000);
    return () => clearInterval(id);
  }, [now]);

  // Sincronizar propina inicial sugerida cuando llegan presets personalizados del restaurante
  useEffect(() => {
    if (catalogMeta?.tipPresets) {
      const configured = parseTipPresets(catalogMeta.tipPresets);
      if (configured.length > 0) {
        setBillTipPercent(configured[0]);
      }
    }
  }, [catalogMeta?.tipPresets]);

  // Generar QR de Reseñas en Google cuando el comensal abre "Pedir la cuenta"
  const reviewsUrl = catalogMeta?.googleReviewsUrl?.trim() || identity.googleReviewsUrl?.trim() || null;
  useEffect(() => {
    if (!isBillOpen || !reviewsUrl) {
      setReviewsQrDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(reviewsUrl, {
      width: 132,
      margin: 1,
      color: { dark: "#111111", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setReviewsQrDataUrl(url);
      })
      .catch(() => {
        if (active) setReviewsQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [isBillOpen, reviewsUrl]);

  const themeStorageKey = `resto_qr_theme_${slug}`;
  const tenantModeKey = `resto_qr_tenant_mode_${slug}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(themeStorageKey);
      if (saved === "light" || saved === "dark") {
        setThemeMode(saved);
      }
    } catch {
      // Ignore if localStorage unavailable
    }
  }, [themeStorageKey]);

  const toggleTheme = () => {
    const next = themeMode === "dark" ? "light" : "dark";
    setThemeMode(next);
    try {
      localStorage.setItem(themeStorageKey, next);
    } catch {
      // Ignore
    }
  };

  const isLight = themeMode === "light";

  // Sincroniza todas las variables de identidad en <html> para que los tokens
  // derivados (--brand, --brand-strong, --font-display-family, radios y modo)
  // se recalculen de inmediato en todo el documento y portales.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    const properties = themeStyle as Record<string, string>;

    for (const [name, value] of Object.entries(properties)) {
      root.style.setProperty(name, value);
    }
    root.classList.toggle("dark", !isLight);
    root.setAttribute("data-surface-mood", identity.surfaceMood || "neutral");
    root.setAttribute("data-corner-radius", identity.cornerRadius || "organic");

    return () => {
      for (const name of Object.keys(properties)) {
        root.style.removeProperty(name);
      }
      root.classList.remove("dark");
      root.removeAttribute("data-surface-mood");
      root.removeAttribute("data-corner-radius");
    };
  }, [themeStyle, isLight, identity.surfaceMood, identity.cornerRadius]);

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
          setCatalogMeta(data);
          if (data.restaurantName) setRestaurantTitle(data.restaurantName);
          if (data.themeMode) {
            try {
              const lastTenantMode = localStorage.getItem(tenantModeKey);
              const userManualMode = localStorage.getItem(themeStorageKey);
              // Si el restaurante cambió su modo en la web o no hay preferencia manual, aplicamos el del restaurante.
              if (lastTenantMode !== data.themeMode || !userManualMode) {
                setThemeMode(data.themeMode);
                localStorage.setItem(tenantModeKey, data.themeMode);
                if (lastTenantMode !== data.themeMode) {
                  localStorage.removeItem(themeStorageKey);
                }
              }
            } catch {
              setThemeMode(data.themeMode);
            }
          }
          const catMap = new Map((data.categories || []).map((c) => [c.id, c]));
          const mapped: MenuItem[] = (data.products || []).map((p) => {
            const cat = catMap.get(p.categoryId);
            return {
              id: p.id,
              categoryId: p.categoryId,
              categoryName: cat?.name || "General",
              categoryNameEn: cat?.nameEn ?? null,
              name: p.name,
              nameEn: p.nameEn ?? null,
              description: p.description || "",
              descriptionEn: p.descriptionEn ?? null,
              price: Number(p.price),
              imageUrl: p.imageUrl ?? null,
              originalPrice: p.originalPrice != null ? Number(p.originalPrice) : null,
              popular: Boolean(p.featured),
              featured: Boolean(p.featured),
              spicy: Boolean(p.spicy),
              vegetarian: Boolean(p.vegetarian),
              glutenFree: Boolean(p.glutenFree),
              isNew: Boolean(p.isNew),
              modifierGroups: p.modifierGroups ?? [],
              soldOut: Boolean(p.soldOut),
            };
          });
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
  }, [slug, initialMenuItems, tenantModeKey, themeStorageKey]);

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
    const scheduleById = new Map(
      (catalogMeta?.categories || []).map((c) => [
        c.id,
        {
          availableFrom: c.availableFrom ?? null,
          availableUntil: c.availableUntil ?? null,
          nameEn: c.nameEn ?? null,
        },
      ]),
    );
    const map = new Map<string, string>();
    menuItems.forEach((item) => {
      if (!map.has(item.categoryId)) {
        map.set(item.categoryId, item.categoryName);
      }
    });
    const evaluated = Array.from(map.entries()).map(([id, name]) => {
      const sched = scheduleById.get(id);
      const availability = isCategoryAvailableNow(
        { availableFrom: sched?.availableFrom, availableUntil: sched?.availableUntil },
        catalogMeta?.timezone,
        now ?? clockTick,
      );
      return {
        id,
        name,
        nameEn: sched?.nameEn ?? null,
        availableFrom: sched?.availableFrom ?? null,
        availableUntil: sched?.availableUntil ?? null,
        availableNow: availability.available,
        isScheduled: availability.isScheduled,
        windowLabel: availability.windowLabel,
      };
    });
    // Priorizar las categorías programadas activas en este horario al inicio de la barra
    return evaluated.sort((a, b) => {
      const rank = (c: (typeof evaluated)[number]) => {
        if (c.isScheduled && c.availableNow) return 0;
        if (!c.isScheduled) return 1;
        return 2;
      };
      return rank(a) - rank(b);
    });
  }, [menuItems, catalogMeta?.categories, catalogMeta?.timezone, now, clockTick]);

  const hasScheduledCategories = useMemo(
    () => categories.some((c) => c.isScheduled),
    [categories],
  );
  const activeScheduledNames = useMemo(
    () => categories.filter((c) => c.isScheduled && c.availableNow).map((c) => c.name),
    [categories],
  );
  const hasOutOfHoursCategories = useMemo(
    () => categories.some((c) => c.isScheduled && !c.availableNow),
    [categories],
  );
  const categoryAvailabilityMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const filteredItems = useMemo(() => {
    return menuItems.filter((item) => {
      const catInfo = categoryAvailabilityMap.get(item.categoryId);
      const hiddenBySchedule =
        hasOutOfHoursCategories &&
        !showAllHours &&
        selectedCategory === "ALL" &&
        searchQuery.trim().length === 0 &&
        catInfo?.isScheduled &&
        !catInfo.availableNow;
      if (hiddenBySchedule) return false;

      const matchesCategory =
        selectedCategory === "ALL" || item.categoryId === selectedCategory;
      const matchesDietary =
        dietaryFilter === "ALL" ||
        (dietaryFilter === "POPULAR" && (item.popular || item.featured)) ||
        (dietaryFilter === "OFFERS" && getDiscountPercent(item.price, item.originalPrice) !== null) ||
        (dietaryFilter === "VEGETARIAN" && item.vegetarian) ||
        (dietaryFilter === "SPICY" && item.spicy) ||
        (dietaryFilter === "GLUTEN_FREE" && item.glutenFree);
      const matchesQuery =
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesDietary && matchesQuery;
    });
  }, [
    menuItems,
    categoryAvailabilityMap,
    hasOutOfHoursCategories,
    showAllHours,
    selectedCategory,
    dietaryFilter,
    searchQuery,
  ]);

  const hasOfferItems = useMemo(
    () => menuItems.some((item) => getDiscountPercent(item.price, item.originalPrice) !== null),
    [menuItems]
  );
  const hasGlutenFreeItems = useMemo(
    () => menuItems.some((item) => Boolean(item.glutenFree)),
    [menuItems]
  );

  const t = MENU_COPY[menuLang];
  const showLanguageSwitcher = useMemo(() => {
    if (catalogMeta?.bilingualMenuEnabled) return true;
    return (
      menuItems.some((it) => Boolean(it.nameEn?.trim() || it.descriptionEn?.trim())) ||
      (catalogMeta?.categories || []).some((c) => Boolean(c.nameEn?.trim()))
    );
  }, [catalogMeta?.bilingualMenuEnabled, catalogMeta?.categories, menuItems]);

  const dishName = (item: Pick<MenuItem, "name" | "nameEn">) =>
    localizedText(menuLang, item.name, item.nameEn);
  const dishDesc = (item: Pick<MenuItem, "description" | "descriptionEn">) =>
    localizedText(menuLang, item.description, item.descriptionEn);

  const lineUnitPrice = (line: CartItem): number => {
    const extra = (line.selectedModifiers ?? []).reduce((s, m) => s + m.priceDelta, 0);
    return line.item.price + extra;
  };

  const cartTotalAmount = useMemo(() => {
    return cart.reduce((acc, line) => acc + lineUnitPrice(line) * line.quantity, 0);
  }, [cart]);

  const cartTotalItems = useMemo(() => {
    return cart.reduce((acc, line) => acc + line.quantity, 0);
  }, [cart]);

  const billSelectedItems = useMemo<SplitItemSelection[]>(() => {
    if (billSplitMode !== "BY_ITEM" || !tableOrderData) return [];
    const list: SplitItemSelection[] = [];
    for (const item of tableOrderData.items) {
      const remaining = Math.max(0, item.quantity - (item.paidQuantity ?? 0));
      const picked = Math.min(remaining, billSplitQtyByItem[item.id] ?? 0);
      if (picked > 0) {
        list.push({ orderItemId: item.id, quantity: picked });
      }
    }
    return list;
  }, [billSplitMode, tableOrderData, billSplitQtyByItem]);

  const effectiveBillSubtotal = useMemo(() => {
    if (!tableOrderData) return 0;
    if (billSplitMode === "BY_ITEM") {
      return billSelectedItems.reduce((sum, sel) => {
        const it = tableOrderData.items.find((x) => x.id === sel.orderItemId);
        return sum + (it ? it.unitPrice * sel.quantity : 0);
      }, 0);
    }
    const hasPartialPaid = tableOrderData.items.some((it) => (it.paidQuantity ?? 0) > 0);
    if (!hasPartialPaid) return tableOrderData.total;
    return tableOrderData.items.reduce(
      (sum, it) => sum + it.unitPrice * Math.max(0, it.quantity - (it.paidQuantity ?? 0)),
      0,
    );
  }, [billSplitMode, tableOrderData, billSelectedItems]);

  const billDiscount = appliedBillCoupon?.valid
    ? Math.min(effectiveBillSubtotal, Number(appliedBillCoupon.discountAmount) || 0)
    : 0;
  const billNetSubtotal = Math.max(0, effectiveBillSubtotal - billDiscount);

  const handleValidateBillCoupon = async () => {
    const code = billCouponInput.trim();
    if (!code || effectiveBillSubtotal <= 0) return;
    setValidatingBillCoupon(true);
    setBillCouponError(null);
    try {
      const res = await api.post<CouponValidationResponse>(
        endpoints.publicMenu.validateCoupon(slug),
        { code, subtotal: effectiveBillSubtotal },
      );
      if (res.valid) {
        setAppliedBillCoupon(res);
        setBillCouponError(null);
        toast.success(res.message);
      } else {
        setAppliedBillCoupon(null);
        setBillCouponError(res.message);
      }
    } catch (err) {
      setAppliedBillCoupon(null);
      setBillCouponError(
        err instanceof ApiError ? err.message : "No se pudo validar el cupón.",
      );
    } finally {
      setValidatingBillCoupon(false);
    }
  };

  // Platillo destacado ("Especial de la Casa")
  const featuredItem = useMemo(() => {
    if (searchQuery.trim().length > 0 || selectedCategory !== "ALL" || dietaryFilter !== "ALL") return null;
    return filteredItems.find((it) => it.featured || it.popular) || filteredItems[0] || null;
  }, [filteredItems, searchQuery, selectedCategory, dietaryFilter]);

  const handleOpenDetail = (item: MenuItem) => {
    const existing = cart.find((l) => l.item.id === item.id);
    setSelectedDetailItem(item);
    setDetailQty(existing ? existing.quantity : 1);
    setDetailNotes(existing?.notes || "");
    const existingIds = existing?.selectedModifiers?.map((m) => m.optionId) ?? [];
    // Preseleccionar la primera opción de cada grupo obligatorio si aún no hay selección
    if (existingIds.length > 0) {
      setDetailSelectedOptionIds(existingIds);
    } else {
      const defaults: string[] = [];
      for (const grp of item.modifierGroups ?? []) {
        if (grp.required && grp.options.length > 0) {
          defaults.push(grp.options[0].id);
        }
      }
      setDetailSelectedOptionIds(defaults);
    }
  };

  const toggleDetailModifierOption = (group: ProductModifierGroup, optionId: string) => {
    setDetailSelectedOptionIds((prev) => {
      const groupOptionIds = new Set(group.options.map((o) => o.id));
      const isSelected = prev.includes(optionId);
      if (!group.multiSelect) {
        const withoutGroup = prev.filter((id) => !groupOptionIds.has(id));
        if (isSelected && !group.required) {
          return withoutGroup;
        }
        return [...withoutGroup, optionId];
      }
      if (isSelected) {
        return prev.filter((id) => id !== optionId);
      }
      const currentInGroup = prev.filter((id) => groupOptionIds.has(id));
      if (group.maxSelect && currentInGroup.length >= group.maxSelect) {
        toast.info(`Máximo ${group.maxSelect} opciones en ${localizedText(menuLang, group.name, group.nameEn)}.`);
        return prev;
      }
      return [...prev, optionId];
    });
  };

  const handleAddDetailToCart = () => {
    if (!selectedDetailItem) return;
    if (selectedDetailItem.soldOut) {
      toast.error(menuLang === "en" ? "This dish is currently sold out." : "Este platillo está agotado.");
      return;
    }
    const groups = selectedDetailItem.modifierGroups ?? [];
    for (const grp of groups) {
      const pickedInGroup = grp.options.filter((o) => detailSelectedOptionIds.includes(o.id));
      if (grp.required && pickedInGroup.length === 0) {
        toast.error(`Elige una opción en "${localizedText(menuLang, grp.name, grp.nameEn)}".`);
        return;
      }
    }
    const chosenModifiers: SelectedCartModifier[] = [];
    for (const grp of groups) {
      for (const opt of grp.options) {
        if (detailSelectedOptionIds.includes(opt.id)) {
          chosenModifiers.push({
            optionId: opt.id,
            groupName: localizedText(menuLang, grp.name, grp.nameEn),
            optionName: localizedText(menuLang, opt.name, opt.nameEn),
            priceDelta: Number(opt.priceDelta ?? 0),
          });
        }
      }
    }

    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(15);
    }
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === selectedDetailItem.id);
      if (existing) {
        return prev.map((line) =>
          line.item.id === selectedDetailItem.id
            ? {
                ...line,
                quantity: detailQty,
                notes: detailNotes || undefined,
                selectedModifiers: chosenModifiers.length > 0 ? chosenModifiers : undefined,
              }
            : line
        );
      }
      return [
        ...prev,
        {
          item: selectedDetailItem,
          quantity: detailQty,
          notes: detailNotes || undefined,
          selectedModifiers: chosenModifiers.length > 0 ? chosenModifiers : undefined,
        },
      ];
    });
    toast.success(`Agregaste ${detailQty}× ${dishName(selectedDetailItem)}`, { duration: 2500 });
    setSelectedDetailItem(null);
  };

  const handleAddToCart = (item: MenuItem) => {
    if (item.soldOut) {
      toast.error(menuLang === "en" ? "This dish is currently sold out." : "Este platillo está agotado.");
      return;
    }
    if (item.modifierGroups && item.modifierGroups.length > 0) {
      handleOpenDetail(item);
      return;
    }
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
    toast.success(`Agregaste 1x ${dishName(item)}`, { duration: 2500 });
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
          modifierOptionIds: line.selectedModifiers?.map((m) => m.optionId),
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

  const handleAskBill = async () => {
    toast.info("💳 Solicitud de cuenta enviada", {
      description: `Caja y mesero preparan el ticket de la Mesa ${tableNumber}.`,
    });
    setIsBillOpen(true);
    setLoadingBill(true);
    try {
      const order = await api.get<OrderResponse>(endpoints.publicMenu.tableOrder(slug, tableNumber));
      setTableOrderData(order);
    } catch {
      if (activeOrder) {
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
  };

  const mood = identity.surfaceMood || "neutral";
  const moodClasses = useMemo(() => {
    if (mood === "warm_paper") {
      return {
        root: isLight ? "bg-[#faf6ee] text-[#2c241d]" : "bg-[#141210] text-[#f4eee6]",
        header: isLight ? "bg-[#faf6ee]/95 border-[#e8dfcf] text-[#2c241d]" : "bg-[#1a1714]/95 border-[#2e2620] text-[#f4eee6]",
        card: isLight ? "bg-[#fffdf9] border-[#e8dfcf] shadow-sm hover:border-brand/60" : "bg-[#1c1815] border-[#2e2620] shadow-md hover:border-brand/50",
        featured: isLight ? "bg-gradient-to-r from-brand/10 via-[#fffdf9] to-[#faf6ee] border-brand/30 hover:border-brand/50 shadow-sm" : "bg-gradient-to-r from-brand/20 via-[#1c1815] to-[#141210] border-brand/30 hover:border-brand/60",
        drawer: isLight ? "bg-[#fffdf9] border-[#e8dfcf] text-[#2c241d]" : "bg-[#1c1815] border-[#2e2620] text-[#f4eee6]",
        subcard: isLight ? "bg-[#faf6ee] border-[#e8dfcf]" : "bg-[#141210] border-[#2e2620]",
      };
    }
    if (mood === "obsidian") {
      return {
        root: isLight ? "bg-white text-neutral-950" : "bg-[#060607] text-neutral-100",
        header: isLight ? "bg-white/95 border-neutral-200 text-neutral-950" : "bg-[#0c0c0e]/95 border-neutral-800 text-neutral-100",
        card: isLight ? "bg-white border-neutral-200 shadow-sm hover:border-brand/70" : "bg-[#0f0f12] border-neutral-800/80 shadow-md hover:border-brand/50",
        featured: isLight ? "bg-gradient-to-r from-brand/10 via-white to-neutral-50 border-brand/30 hover:border-brand/50 shadow-sm" : "bg-gradient-to-r from-brand/20 via-[#0f0f12] to-[#060607] border-brand/30 hover:border-brand/60",
        drawer: isLight ? "bg-white border-neutral-200 text-neutral-950" : "bg-[#0f0f12] border-neutral-800 text-neutral-100",
        subcard: isLight ? "bg-neutral-50 border-neutral-200" : "bg-[#070709] border-neutral-800",
      };
    }
    // neutral
    return {
      root: isLight ? "bg-[#faf7f2] text-stone-900" : "bg-neutral-950 text-neutral-100",
      header: isLight ? "bg-[#faf7f2]/95 border-stone-200/90 shadow-sm" : "bg-neutral-900/90 border-neutral-800/80 shadow-lg shadow-black/40",
      card: isLight ? "bg-white border-stone-200/90 hover:border-brand/60 shadow-sm hover:shadow-md hover:shadow-stone-200" : "bg-gradient-to-br from-neutral-900/90 to-neutral-900/50 border-neutral-800/80 hover:border-brand/40 shadow-md hover:shadow-xl hover:shadow-black/50",
      featured: isLight ? "bg-gradient-to-r from-brand/10 via-stone-50 to-white border-brand/30 hover:border-brand/50 shadow-stone-200/50" : "bg-gradient-to-r from-brand/20 via-neutral-900 to-neutral-900 border-brand/30 hover:border-brand/60",
      drawer: isLight ? "bg-white border-stone-200 text-stone-900" : "bg-neutral-900 border-neutral-800 text-neutral-100",
      subcard: isLight ? "bg-stone-50 border-stone-200" : "bg-neutral-950/70 border-neutral-800/80",
    };
  }, [mood, isLight]);

  return (
    <div
      data-tenant-theme={isLight ? "light" : "dark"}
      data-surface-mood={mood}
      data-corner-radius={identity.cornerRadius || "organic"}
      style={themeStyle}
      className={cn(
        "min-h-screen flex flex-col pb-32 max-w-4xl mx-auto shadow-2xl transition-colors duration-200 selection:bg-brand selection:text-brand-foreground",
        !isLight && "dark",
        moodClasses.root
      )}
    >
      {/* Portada / Banner si está configurado */}
      {identity.bannerUrl && (
        <div className="h-36 sm:h-48 w-full overflow-hidden relative border-b border-border/40 shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={identity.bannerUrl}
            alt="Portada"
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.target as HTMLElement).style.display = "none";
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
        </div>
      )}

      {/* HEADER HERO SUPERIOR (Sticky junto con Banner Estacional y Promocional) */}
      <header
        className={cn(
          "sticky top-0 z-30 backdrop-blur-xl border-b transition-colors duration-200 overflow-hidden",
          moodClasses.header
        )}
      >
        {/* AMBIENTE ESTACIONAL TEMPORAL EN 1 CLIC (SIN ALTERAR LA MARCA) */}
        <SeasonalBanner seasonalTheme={identity.seasonalTheme} />

        {/* BANNER PROMOCIONAL / ANUNCIOS EN VIVO (siempre visible con el color exacto de marca) */}
        {identity.promoBannerText && !isPromoDismissed && (
          <div
            role="region"
            aria-label="Promoción especial"
            className="relative z-40 px-4 py-2 text-xs flex items-center justify-between font-bold bg-brand text-brand-foreground shadow-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FlameIcon className="w-4 h-4 shrink-0 animate-pulse" />
              <span className="truncate">{identity.promoBannerText}</span>
            </div>
            <button
              type="button"
              onClick={() => setIsPromoDismissed(true)}
              aria-label="Cerrar banner de promoción"
              className="p-1 rounded-md opacity-80 hover:opacity-100 transition-opacity ml-2 shrink-0"
            >
              <XIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="relative px-4 pt-3.5 pb-3.5 sm:px-6">
          {/* Ambient Glow derivado de la marca */}
          <div
            className="absolute top-0 right-1/4 w-72 h-36 rounded-full blur-3xl pointer-events-none opacity-20"
            style={{ backgroundColor: "var(--brand)" }}
          />

          {/* FILA PRINCIPAL: Identidad + Acciones rápidas sin encimarse en móvil */}
          <div className="relative flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-between gap-2.5 min-w-0">
              <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                {/* Logo o Monograma oficial del restaurante */}
                {identity.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={identity.logoUrl}
                    alt={restaurantTitle}
                    style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
                    className="size-11 sm:size-12 object-contain border bg-white p-1 shadow-sm shrink-0"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = "none";
                    }}
                  />
                ) : (
                  <div
                    className="size-11 sm:size-12 flex items-center justify-center font-bold text-xl sm:text-2xl shadow-sm text-brand-foreground shrink-0 bg-brand"
                    style={{
                      fontFamily: "var(--font-display-family)",
                      borderRadius: "min(var(--card-radius), 0.75rem)",
                    }}
                    aria-hidden
                  >
                    {monogramOf(restaurantTitle)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand/15 border border-brand/30 text-[10px] uppercase font-extrabold tracking-wider text-brand shrink-0">
                      <SparklesIcon className="w-2.5 h-2.5" /> RestoHub
                    </span>
                    <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-extrabold px-2 py-0.5 text-[11px] flex items-center gap-1 shadow-sm shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {t.tableLabel} {tableNumber}
                    </Badge>
                  </div>
                  <h1
                    className={cn(
                      "text-xl sm:text-2xl font-black capitalize tracking-tight leading-tight truncate mt-0.5",
                      isLight ? "text-stone-900" : "text-white"
                    )}
                    style={{ fontFamily: "var(--font-display-family)" }}
                  >
                    {restaurantTitle}
                  </h1>
                  {identity.slogan && (
                    <p className="text-xs text-muted-foreground truncate max-w-sm">
                      {identity.slogan}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* CONMUTADOR BILINGÜE ES / EN */}
              {showLanguageSwitcher && (
                <div
                  role="group"
                  aria-label="Idioma del menú"
                  className={cn(
                    "inline-flex h-9 items-center rounded-xl border p-0.5 text-[11px] font-black shrink-0",
                    isLight
                      ? "bg-white border-stone-300 text-stone-700"
                      : "bg-neutral-800/90 border-neutral-700/80 text-neutral-300",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setMenuLang("es")}
                    className={cn(
                      "rounded-lg px-2 py-1 transition-colors",
                      menuLang === "es" && "bg-brand text-brand-foreground",
                    )}
                  >
                    ES
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuLang("en")}
                    className={cn(
                      "rounded-lg px-2 py-1 transition-colors",
                      menuLang === "en" && "bg-brand text-brand-foreground",
                    )}
                  >
                    EN
                  </button>
                </div>
              )}

              {/* BOTÓN TARJETA DE SELLOS DIGITAL */}
              {catalogMeta?.loyaltyEnabled !== false && (
                <button
                  type="button"
                  onClick={() => setIsLoyaltyOpen(true)}
                  aria-label={menuLang === "en" ? "Digital Stamp Card" : "Tarjeta de sellos"}
                  title={menuLang === "en" ? "Digital Stamp Card" : "Tarjeta de sellos"}
                  className={cn(
                    "h-9 px-2.5 rounded-xl border flex items-center gap-1.5 text-xs font-extrabold transition-all shadow-sm active:scale-95 shrink-0",
                    isLight
                      ? "bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100"
                      : "bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-500/25",
                  )}
                >
                  <GiftIcon className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">
                    {menuLang === "en" ? "Stamps" : "Sellos"}
                  </span>
                </button>
              )}

              {/* BOTÓN CONMUTADOR DE TEMA */}
              <button
                onClick={toggleTheme}
                aria-label={isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
                title={isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
                className={cn(
                  "h-9 w-9 sm:w-auto sm:px-2.5 rounded-xl border flex items-center justify-center transition-all shadow-sm active:scale-95 shrink-0",
                  isLight
                    ? "bg-brand/10 border-brand/30 text-brand-strong hover:bg-brand/15"
                    : "bg-neutral-800/90 border-neutral-700/80 text-brand hover:bg-neutral-800"
                )}
              >
                {isLight ? <MoonIcon className="w-4 h-4 text-brand-strong" /> : <SunIcon className="w-4 h-4 text-brand" />}
              </button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleCallWaiter}
                className={cn(
                  "flex-1 sm:flex-initial h-9 px-3 text-xs font-bold shadow-sm active:scale-95 transition-all",
                  isLight
                    ? "bg-white border-stone-300 text-stone-800 hover:text-brand-strong hover:border-brand/40"
                    : "bg-neutral-800/90 border-neutral-700/80 text-neutral-200 hover:text-brand hover:border-brand/50 hover:bg-neutral-800"
                )}
              >
                <BellRingIcon className="w-3.5 h-3.5 mr-1.5 text-brand" />
                {t.waiterBtn}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleAskBill}
                className={cn(
                  "flex-1 sm:flex-initial h-9 px-3 text-xs font-bold shadow-sm active:scale-95 transition-all",
                  isLight
                    ? "bg-white border-stone-300 text-stone-800 hover:text-emerald-700 hover:border-emerald-400"
                    : "bg-neutral-800/90 border-neutral-700/80 text-neutral-200 hover:text-emerald-400 hover:border-emerald-500/50 hover:bg-neutral-800"
                )}
              >
                <CreditCardIcon className="w-3.5 h-3.5 mr-1.5 text-emerald-500" />
                {t.billBtn}
              </Button>
            </div>
          </div>

        {/* BUSCADOR MODERNO */}
        <div className="mt-3 relative">
          <SearchIcon className={cn("w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2", isLight ? "text-stone-400" : "text-neutral-400")} />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className={cn(
              "pl-10 pr-9 text-xs h-10 rounded-2xl transition-all shadow-inner",
              isLight
                ? "bg-white border-stone-300 text-stone-900 placeholder:text-stone-400 focus:border-brand focus:ring-1 focus:ring-brand/20"
                : "bg-neutral-950/60 border-neutral-800/90 text-neutral-100 placeholder:text-neutral-500 focus:border-brand focus:ring-1 focus:ring-brand/30"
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

        {/* SALUDO CONTEXTUAL POR HORARIO + CARTA DEL MOMENTO */}
        <div
          data-testid="menu-time-greeting"
          className={cn(
            "mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs",
            isLight
              ? "bg-brand/[0.06] border-brand/20 text-stone-800"
              : "bg-brand/[0.10] border-brand/25 text-neutral-100",
          )}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm leading-none shrink-0" aria-hidden>
              {timeGreeting.emoji}
            </span>
            <p className="truncate">
              <strong className="font-extrabold">
                {menuLang === "en"
                  ? timeGreeting.hour >= 5 && timeGreeting.hour < 12
                    ? t.greetings.morning
                    : timeGreeting.hour >= 12 && timeGreeting.hour < 18
                    ? t.greetings.afternoon
                    : t.greetings.evening
                  : timeGreeting.greeting}
              </strong>{" "}
              <span className={isLight ? "text-stone-600" : "text-neutral-300"}>
                {activeScheduledNames.length > 0
                  ? `${t.greetings.availableNowPrefix} ${activeScheduledNames.join(" · ")}`
                  : menuLang === "en"
                  ? timeGreeting.hour >= 5 && timeGreeting.hour < 12
                    ? t.greetings.morningSub
                    : timeGreeting.hour >= 12 && timeGreeting.hour < 18
                    ? t.greetings.afternoonSub
                    : t.greetings.eveningSub
                  : timeGreeting.subtitle}
              </span>
            </p>
          </div>
          {hasScheduledCategories && hasOutOfHoursCategories && (
            <button
              type="button"
              onClick={() => setShowAllHours((prev) => !prev)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-all shrink-0",
                !showAllHours
                  ? "border-brand bg-brand text-brand-foreground"
                  : isLight
                  ? "border-stone-300 bg-white text-stone-700 hover:border-brand/50"
                  : "border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-brand/50",
              )}
            >
              <ClockIcon className="w-3 h-3" />
              {showAllHours ? t.viewCurrentHours : t.viewAllHours}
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
                ? "bg-brand text-brand-foreground shadow-md shadow-brand/25 scale-[1.02]"
                : isLight
                ? "bg-white border border-stone-200 text-stone-700 hover:text-stone-900 hover:bg-stone-100"
                : "bg-neutral-800/80 border border-neutral-700/60 text-neutral-300 hover:text-white hover:bg-neutral-800"
            )}
          >
            <span>🍽️</span>
            <span>{t.allCategories} ({menuItems.length})</span>
          </button>
          {categories.map((cat) => {
            const count = menuItems.filter((i) => i.categoryId === cat.id).length;
            const isSelected = selectedCategory === cat.id;
            const emoji = getCategoryEmoji(cat.name);
            const isOutOfHours = cat.isScheduled && !cat.availableNow;
            return (
              <button
                key={cat.id}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  if (isOutOfHours) {
                    setShowAllHours(true);
                  }
                }}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5",
                  isSelected
                    ? "bg-brand text-brand-foreground shadow-md shadow-brand/25 scale-[1.02]"
                    : isOutOfHours
                    ? isLight
                      ? "bg-stone-100/80 border border-dashed border-stone-300 text-stone-500 hover:text-stone-800"
                      : "bg-neutral-900/60 border border-dashed border-neutral-700 text-neutral-400 hover:text-neutral-200"
                    : isLight
                    ? "bg-white border border-stone-200 text-stone-700 hover:text-stone-900 hover:bg-stone-100"
                    : "bg-neutral-800/80 border border-neutral-700/60 text-neutral-300 hover:text-white hover:bg-neutral-800"
                )}
              >
                <span>{emoji}</span>
                <span>{localizedText(menuLang, cat.name, cat.nameEn)} ({count})</span>
                {cat.isScheduled && cat.availableNow && (
                  <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.2 text-[9px] font-black uppercase text-emerald-600 dark:text-emerald-300">
                    {t.nowBadge}
                  </span>
                )}
                {isOutOfHours && cat.windowLabel && (
                  <span className="text-[10px] font-mono opacity-75">
                    ({cat.windowLabel})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* FILTROS RÁPIDOS GASTRONÓMICOS */}
        <div
          className={cn(
            "mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 border-t",
            isLight ? "border-stone-200" : "border-neutral-800/50"
          )}
        >
          <span className={cn("text-[10px] font-black uppercase tracking-wider pl-0.5", isLight ? "text-stone-500" : "text-neutral-500")}>
            Filtro rápido:
          </span>
          {[
            { id: "ALL", label: "Todos", icon: "✨" },
            { id: "POPULAR", label: "Populares", icon: "⭐" },
            ...(hasOfferItems ? [{ id: "OFFERS", label: "Ofertas", icon: "🏷️" }] : []),
            { id: "VEGETARIAN", label: "Vegetarianos", icon: "🌱" },
            { id: "SPICY", label: "Picantes", icon: "🌶️" },
            ...(hasGlutenFreeItems ? [{ id: "GLUTEN_FREE", label: "Sin gluten", icon: "🌾" }] : []),
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setDietaryFilter(f.id as typeof dietaryFilter)}
              className={cn(
                "px-2.5 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all flex items-center gap-1",
                dietaryFilter === f.id
                  ? "bg-brand/20 text-brand-strong dark:text-brand border border-brand/50 shadow-xs font-black"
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
        </div>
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
      {featuredItem && !isLoadingCatalog && (() => {
        const featuredVisual = getFoodVisual(featuredItem.name, featuredItem.categoryName);
        const featuredDiscount = getDiscountPercent(featuredItem.price, featuredItem.originalPrice);
        return (
        <section className="mx-4 mt-4">
          <div
            onClick={() => handleOpenDetail(featuredItem)}
            style={{ borderRadius: "var(--card-radius)" }}
            className={cn(
              "group relative overflow-hidden border p-4 shadow-xl cursor-pointer transition-all",
              moodClasses.featured
            )}
          >
            <div className="flex flex-col sm:flex-row gap-4 items-center">
              <div
                style={{ borderRadius: "calc(var(--card-radius) * 0.7)" }}
                className="relative w-full sm:w-44 h-36 sm:h-32 flex-shrink-0 overflow-hidden bg-neutral-800 shadow-md"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveDishImage(featuredItem, featuredVisual.image)}
                  onError={handleDishImgError(featuredVisual.image)}
                  alt={featuredItem.name}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
                <Badge className="absolute top-2 left-2 bg-brand text-brand-foreground font-black text-[10px] px-2 py-0.5 border-none shadow-md flex items-center gap-1">
                  <StarIcon className="w-3 h-3 fill-current" /> Recomendación
                </Badge>
                {featuredDiscount !== null && (
                  <span className="absolute top-2 right-2 rounded-full bg-rose-600 text-white font-black text-[10px] px-2 py-0.5 shadow-md">
                    −{featuredDiscount}%
                  </span>
                )}
              </div>

              <div className="flex-1 w-full flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3
                      className={cn(
                        "text-base sm:text-lg font-black leading-snug transition-colors",
                        isLight ? "text-stone-900 group-hover:text-brand" : "text-white group-hover:text-brand"
                      )}
                      style={{ fontFamily: "var(--font-display-family)" }}
                    >
                      {dishName(featuredItem)}
                    </h3>
                    {featuredItem.isNew && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-violet-500/20 text-violet-600 dark:text-violet-300">
                        ✨ Nuevo
                      </span>
                    )}
                    {featuredItem.spicy && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-red-500/15 text-red-600 dark:text-red-400">
                        🌶️ Picante
                      </span>
                    )}
                    {featuredItem.vegetarian && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                        🌱 Vegetariano
                      </span>
                    )}
                    {featuredItem.glutenFree && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        🌾 Sin gluten
                      </span>
                    )}
                  </div>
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
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className="text-lg font-black text-brand">
                      {formatPrice(featuredItem.price)} <span className={cn("text-xs font-normal", isLight ? "text-stone-500" : "text-neutral-400")}>{currencyConfig.code}</span>
                    </span>
                    {featuredDiscount !== null && featuredItem.originalPrice != null && (
                      <span className={cn("text-xs line-through tabular-nums", isLight ? "text-stone-400" : "text-neutral-500")}>
                        {formatPrice(featuredItem.originalPrice)}
                      </span>
                    )}
                  </div>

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
                        className="h-8 px-3.5 rounded-xl bg-brand hover:bg-brand/90 text-brand-foreground font-black text-xs shadow-md shadow-brand/20 active:scale-95 transition-all"
                      >
                        <PlusIcon className="w-3.5 h-3.5 mr-1" /> Agregar
                      </Button>
                    ) : (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={cn(
                          "flex items-center gap-2 p-1 rounded-xl border shadow-md",
                          isLight ? "bg-stone-100 border-brand/40" : "bg-neutral-950 border-brand/50"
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
                        <span className="text-xs font-black px-1.5 text-brand">{qty}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(featuredItem);
                          }}
                          className="w-6 h-6 flex items-center justify-center rounded-lg bg-brand text-brand-foreground font-black active:scale-90"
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
        );
      })()}

      {/* LISTADO DE PLATILLOS (GRID ADAPTATIVO: 1 COL EN MÓVIL, 2 COLS EN TABLET) */}
      <main className="p-4">
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className={cn("text-xs font-black uppercase tracking-wider flex items-center gap-1.5", isLight ? "text-stone-500" : "text-neutral-400")}>
            <span>{selectedCategory === "ALL" ? "Menú Completo" : "Platillos Disponibles"}</span>
            <span className={isLight ? "text-stone-400" : "text-neutral-600"}>•</span>
            <span className={cn("font-mono font-bold", isLight ? "text-brand-strong" : "text-brand")}>{filteredItems.length} opciones</span>
          </h2>
        </div>

        {isLoadingCatalog ? (
          identity.menuLayout === "editorial" ? (
            <div className="space-y-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  style={{ borderRadius: "var(--card-radius)" }}
                  className={cn("border animate-pulse overflow-hidden", isLight ? "bg-stone-100 border-stone-200" : "bg-neutral-900/40 border-neutral-800/60")}
                >
                  <div className={cn("h-44 w-full", isLight ? "bg-stone-200" : "bg-neutral-800")} />
                  <div className="p-4 space-y-2.5">
                    <div className={cn("h-4 rounded-lg w-1/3", isLight ? "bg-stone-200" : "bg-neutral-800")} />
                    <div className={cn("h-3 rounded-lg w-2/3", isLight ? "bg-stone-200/70" : "bg-neutral-800/60")} />
                  </div>
                </div>
              ))}
            </div>
          ) : identity.menuLayout === "bistro" ? (
            <div className="space-y-2">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  style={{ borderRadius: "var(--card-radius)" }}
                  className={cn("p-3 border animate-pulse flex items-center gap-3", isLight ? "bg-stone-100 border-stone-200" : "bg-neutral-900/40 border-neutral-800/60")}
                >
                  <div className={cn("w-16 h-16 rounded-xl shrink-0", isLight ? "bg-stone-200" : "bg-neutral-800/70")} />
                  <div className="flex-1 space-y-2">
                    <div className={cn("h-3.5 rounded w-1/2", isLight ? "bg-stone-200" : "bg-neutral-800")} />
                    <div className={cn("h-2.5 rounded w-3/4", isLight ? "bg-stone-200/70" : "bg-neutral-800/60")} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  style={{ borderRadius: "var(--card-radius)" }}
                  className={cn(
                    "p-3.5 border animate-pulse flex gap-3.5 items-center",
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
          )
        ) : filteredItems.length === 0 ? (
          <div
            style={{ borderRadius: "var(--card-radius)" }}
            className={cn(
              "text-center py-16 border",
              isLight ? "bg-white border-stone-200 text-stone-500" : "bg-neutral-900/30 border-neutral-900 text-neutral-500"
            )}
          >
            <UtensilsCrossedIcon className={cn("w-12 h-12 mx-auto mb-2 stroke-[1.5]", isLight ? "text-stone-400" : "text-neutral-600")} />
            <p className={cn("text-sm font-semibold", isLight ? "text-stone-800" : "text-neutral-300")}>No encontramos platillos disponibles</p>
            <p className={cn("text-xs mt-0.5", isLight ? "text-stone-500" : "text-neutral-500")}>Intenta con otra búsqueda o selecciona otra categoría.</p>
          </div>
        ) : identity.menuLayout === "editorial" ? (
          /* =========================================================================
             ARQUETIPO EDITORIAL: Portadas panorámicas cinematográficas, gran impacto
             ========================================================================= */
          <div className="space-y-4">
            {filteredItems.map((item) => {
              const inCart = cart.find((l) => l.item.id === item.id);
              const qty = inCart ? inCart.quantity : 0;
              const visual = getFoodVisual(item.name, item.categoryName);
              const discountPct = getDiscountPercent(item.price, item.originalPrice);

              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenDetail(item)}
                  style={{ borderRadius: "var(--card-radius)" }}
                  className={cn(
                    "group relative overflow-hidden border transition-all duration-200 cursor-pointer shadow-md",
                    moodClasses.card
                  )}
                >
                  {/* Foto Panorámica Editorial */}
                  <div className="relative h-44 sm:h-56 w-full overflow-hidden bg-neutral-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveDishImage(item, visual.image)}
                      onError={handleDishImgError(visual.image)}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />

                    {/* Badges Flotantes sobre la Imagen */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(item.featured || item.popular) && (
                          <Badge className="bg-brand text-brand-foreground font-black text-[10px] px-2 py-0.5 border-none shadow-md flex items-center gap-1">
                            <SparklesIcon className="w-3 h-3" /> Del Chef
                          </Badge>
                        )}
                        {item.isNew && (
                          <Badge className="bg-violet-600 text-white font-black text-[10px] px-2 py-0.5 border-none shadow-md">
                            ✨ Nuevo
                          </Badge>
                        )}
                        {item.spicy && (
                          <Badge className="bg-red-500 text-white font-black text-[10px] px-2 py-0.5 border-none shadow-md flex items-center gap-1">
                            <FlameIcon className="w-3 h-3" /> Picante
                          </Badge>
                        )}
                        {item.vegetarian && (
                          <Badge className="bg-emerald-600 text-white font-black text-[10px] px-2 py-0.5 border-none shadow-md">
                            🌱 Veg
                          </Badge>
                        )}
                        {item.glutenFree && (
                          <Badge className="bg-amber-600 text-white font-black text-[10px] px-2 py-0.5 border-none shadow-md">
                            🌾 Sin gluten
                          </Badge>
                        )}
                        {visual.prepTime && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-900/80 backdrop-blur text-neutral-200 border border-neutral-700/60 shadow">
                            ⏱️ ~{visual.prepTime}
                          </span>
                        )}
                      </div>
                      {discountPct !== null && (
                        <span className="shrink-0 rounded-full bg-rose-600 text-white font-black text-[11px] px-2.5 py-0.5 shadow-md">
                          −{discountPct}%
                        </span>
                      )}
                    </div>

                    <span className="absolute bottom-2.5 right-3 text-lg filter drop-shadow">
                      {visual.emoji}
                    </span>
                  </div>

                  {/* Cuerpo Editorial */}
                  <div className="p-4 sm:p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3
                          className={cn(
                            "text-base sm:text-xl font-black transition-colors leading-snug",
                            isLight ? "text-stone-900 group-hover:text-brand" : "text-white group-hover:text-brand"
                          )}
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          {dishName(item)}
                        </h3>
                        <div className="flex items-baseline gap-1.5 shrink-0">
                          {discountPct !== null && item.originalPrice != null && (
                            <span className={cn("text-xs line-through tabular-nums", isLight ? "text-stone-400" : "text-neutral-500")}>
                              {formatPrice(item.originalPrice)}
                            </span>
                          )}
                          <span className="text-base sm:text-xl font-black text-brand">
                            {formatPrice(item.price)} <span className="text-xs font-normal text-muted-foreground">{currencyConfig.code}</span>
                          </span>
                        </div>
                      </div>

                      <p
                        className={cn(
                          "text-xs sm:text-sm mt-1.5 line-clamp-2 leading-relaxed",
                          isLight ? "text-stone-600" : "text-neutral-400"
                        )}
                      >
                        {dishDesc(item) || "Ingredientes seleccionados, preparado al momento para tu mesa."}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-border/50 flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        {item.categoryName}
                      </span>

                      {qty === 0 ? (
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                          }}
                          className="h-8 px-4 rounded-xl bg-brand hover:bg-brand/90 text-brand-foreground font-black text-xs shadow-md shadow-brand/20 active:scale-95 transition-all flex items-center gap-1"
                        >
                          <PlusIcon className="w-3.5 h-3.5 mr-1" /> Agregar a la orden
                        </Button>
                      ) : (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={cn(
                            "flex items-center gap-2 p-1 rounded-xl border shadow-md",
                            isLight ? "bg-stone-100 border-brand/40" : "bg-neutral-950 border-brand/50"
                          )}
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDecrement(item.id);
                            }}
                            className={cn(
                              "w-7 h-7 flex items-center justify-center rounded-lg active:scale-90 font-bold",
                              isLight ? "bg-stone-200 hover:bg-stone-300 text-stone-800" : "bg-neutral-800 hover:bg-neutral-700 text-neutral-200"
                            )}
                          >
                            <MinusIcon className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-black px-2 text-brand">
                            {qty}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddToCart(item);
                            }}
                            className="w-7 h-7 flex items-center justify-center rounded-lg bg-brand hover:bg-brand/90 text-brand-foreground active:scale-90 font-black"
                          >
                            <PlusIcon className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : identity.menuLayout === "bistro" ? (
          /* =========================================================================
             ARQUETIPO BISTRÓ: Lista compacta, elegante y de alta densidad para scanning
             ========================================================================= */
          <div className="space-y-2">
            {filteredItems.map((item) => {
              const inCart = cart.find((l) => l.item.id === item.id);
              const qty = inCart ? inCart.quantity : 0;
              const visual = getFoodVisual(item.name, item.categoryName);
              const discountPct = getDiscountPercent(item.price, item.originalPrice);

              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenDetail(item)}
                  style={{ borderRadius: "var(--card-radius)" }}
                  className={cn(
                    "group relative p-2.5 sm:p-3 border transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer shadow-xs",
                    moodClasses.card
                  )}
                >
                  {/* Miniatura cuadrada */}
                  <div
                    style={{ borderRadius: "calc(var(--card-radius) * 0.6)" }}
                    className="relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 overflow-hidden bg-neutral-800 border border-border/40 shadow-xs"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveDishImage(item, visual.image)}
                      onError={handleDishImgError(visual.image)}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                    {discountPct !== null && (
                      <span className="absolute top-0.5 left-0.5 rounded bg-rose-600 text-white font-black text-[9px] px-1 leading-tight shadow">
                        −{discountPct}%
                      </span>
                    )}
                    <span className="absolute bottom-0.5 right-0.5 text-xs filter drop-shadow">
                      {visual.emoji}
                    </span>
                  </div>

                  {/* Información central con título y descripción */}
                  <div className="flex-1 min-w-0 pr-1">
                    <div className="flex items-center gap-1 flex-wrap">
                      <h3
                        className={cn(
                          "text-xs sm:text-sm font-bold truncate transition-colors",
                          isLight ? "text-stone-900 group-hover:text-brand" : "text-white group-hover:text-brand"
                        )}
                        style={{ fontFamily: "var(--font-display-family)" }}
                      >
                        {dishName(item)}
                      </h3>
                      {(item.featured || item.popular) && (
                        <span className="text-[9px] font-black text-brand bg-brand/10 border border-brand/20 px-1.5 rounded">
                          ⭐ Chef
                        </span>
                      )}
                      {item.isNew && (
                        <span className="text-[9px] font-black text-violet-600 dark:text-violet-300 bg-violet-500/15 border border-violet-500/25 px-1.5 rounded">
                          ✨ Nuevo
                        </span>
                      )}
                      {item.spicy && (
                        <span className="text-[9px] font-black text-red-500 bg-red-500/10 border border-red-500/20 px-1 rounded" title="Picante">
                          🌶️
                        </span>
                      )}
                      {item.vegetarian && (
                        <span className="text-[9px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1 rounded" title="Vegetariano">
                          🌱
                        </span>
                      )}
                      {item.glutenFree && (
                        <span className="text-[9px] font-black text-amber-600 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-1 rounded" title="Sin gluten">
                          🌾
                        </span>
                      )}
                    </div>

                    <p
                      className={cn(
                        "text-[11px] truncate mt-0.5",
                        isLight ? "text-stone-500" : "text-neutral-400"
                      )}
                    >
                      {dishDesc(item) || "Receta artesanal fresca."}
                    </p>
                  </div>

                  {/* Precio y Acción rápida */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right">
                      {discountPct !== null && item.originalPrice != null && (
                        <div className={cn("text-[10px] line-through tabular-nums leading-none", isLight ? "text-stone-400" : "text-neutral-500")}>
                          {formatPrice(item.originalPrice)}
                        </div>
                      )}
                      <span className="text-xs sm:text-sm font-black text-brand">
                        {formatPrice(item.price)}
                      </span>
                    </div>

                    {qty === 0 ? (
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddToCart(item);
                        }}
                        style={{ borderRadius: "calc(var(--card-radius) * 0.6)" }}
                        className="h-8 px-2.5 bg-brand hover:bg-brand/90 text-brand-foreground font-black text-xs shadow-xs active:scale-90 transition-all flex items-center gap-1"
                      >
                        <PlusIcon className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Agregar</span>
                      </Button>
                    ) : (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        style={{ borderRadius: "calc(var(--card-radius) * 0.6)" }}
                        className={cn(
                          "flex items-center gap-1 p-0.5 border shadow-xs",
                          isLight ? "bg-stone-100 border-brand/40" : "bg-neutral-950 border-brand/50"
                        )}
                      >
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDecrement(item.id);
                          }}
                          className={cn(
                            "w-6 h-6 flex items-center justify-center rounded active:scale-90",
                            isLight ? "bg-stone-200 text-stone-800" : "bg-neutral-800 text-neutral-200"
                          )}
                        >
                          <MinusIcon className="w-3 h-3" />
                        </button>
                        <span className="text-xs font-black px-1 text-brand">
                          {qty}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                          }}
                          className="w-6 h-6 flex items-center justify-center rounded bg-brand text-brand-foreground font-black active:scale-90"
                        >
                          <PlusIcon className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* =========================================================================
             ARQUETIPO GRID: Cuadrícula interactiva de 2 columnas balanceada
             ========================================================================= */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredItems.map((item) => {
              const inCart = cart.find((l) => l.item.id === item.id);
              const qty = inCart ? inCart.quantity : 0;
              const visual = getFoodVisual(item.name, item.categoryName);
              const discountPct = getDiscountPercent(item.price, item.originalPrice);
              const hasCustomBadges = Boolean(
                item.featured || item.popular || item.isNew || item.spicy || item.vegetarian || item.glutenFree
              );

              return (
                <div
                  key={item.id}
                  onClick={() => handleOpenDetail(item)}
                  style={{ borderRadius: "var(--card-radius)" }}
                  className={cn(
                    "group relative p-3.5 border transition-all duration-200 flex gap-3.5 items-stretch cursor-pointer",
                    moodClasses.card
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
                              ? "text-stone-900 group-hover:text-brand"
                              : "text-white group-hover:text-brand"
                          )}
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          {dishName(item)}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 mt-1 flex-wrap">
                        {(item.featured || item.popular) && (
                          <Badge className="bg-brand/20 text-brand border-none px-1.5 py-0 text-[10px] font-bold flex items-center gap-0.5">
                            <SparklesIcon className="w-2.5 h-2.5" /> Del Chef
                          </Badge>
                        )}
                        {item.isNew && (
                          <Badge className="bg-violet-500/20 text-violet-600 dark:text-violet-300 border-none px-1.5 py-0 text-[10px] font-bold">
                            ✨ Nuevo
                          </Badge>
                        )}
                        {item.spicy && (
                          <Badge className="bg-red-500/20 text-red-600 dark:text-red-400 border-none px-1.5 py-0 text-[10px] font-bold flex items-center gap-0.5">
                            <FlameIcon className="w-2.5 h-2.5" /> Picante
                          </Badge>
                        )}
                        {item.vegetarian && (
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-none px-1.5 py-0 text-[10px] font-bold">
                            🌱 Veg
                          </Badge>
                        )}
                        {item.glutenFree && (
                          <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none px-1.5 py-0 text-[10px] font-bold">
                            🌾 Sin gluten
                          </Badge>
                        )}
                        {visual.badge && !hasCustomBadges && (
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
                        {dishDesc(item) || "Ingredientes seleccionados, preparado al momento para tu mesa."}
                      </p>
                    </div>

                    <div
                      className={cn(
                        "mt-3 pt-2 border-t flex items-center justify-between gap-2",
                        isLight ? "border-stone-200" : "border-neutral-800/60"
                      )}
                    >
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-base font-black text-brand">
                          {formatPrice(item.price)}
                        </span>
                        {discountPct !== null && item.originalPrice != null && (
                          <span className={cn("text-[11px] line-through tabular-nums", isLight ? "text-stone-400" : "text-neutral-500")}>
                            {formatPrice(item.originalPrice)}
                          </span>
                        )}
                      </div>

                      {item.soldOut ? (
                        <span className="h-8 px-2.5 rounded-xl bg-rose-500/15 text-rose-500 font-black text-[11px] flex items-center">
                          🚫 {menuLang === "en" ? "Sold out" : "Agotado"}
                        </span>
                      ) : qty === 0 ? (
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                          }}
                          className="h-8 px-3 rounded-xl bg-brand hover:bg-brand/90 text-brand-foreground font-black text-xs shadow-md shadow-brand/20 active:scale-90 transition-all flex items-center gap-1"
                        >
                          <PlusIcon className="w-3.5 h-3.5" /> {t.addBtn}
                        </Button>
                      ) : (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={cn(
                            "flex items-center gap-2 p-1 rounded-xl border shadow-md",
                            isLight ? "bg-stone-100 border-brand/40" : "bg-neutral-950 border-brand/50"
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
                          <span className="text-xs font-black px-1 text-brand">
                            {qty}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddToCart(item);
                            }}
                            className="w-6 h-6 flex items-center justify-center rounded-lg bg-brand hover:bg-brand/90 text-brand-foreground active:scale-90 font-black"
                          >
                            <PlusIcon className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* COLUMNA FOTOGRAFÍA GASTRONÓMICA */}
                  <div
                    style={{ borderRadius: "calc(var(--card-radius) * 0.7)" }}
                    className={cn(
                      "relative w-24 h-24 sm:w-28 sm:h-28 flex-shrink-0 overflow-hidden border shadow-md self-center",
                      isLight ? "bg-stone-100 border-stone-200" : "bg-neutral-800 border-neutral-700/60"
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveDishImage(item, visual.image)}
                      onError={handleDishImgError(visual.image)}
                      alt={item.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
                    {discountPct !== null && (
                      <span className="absolute top-1.5 left-1.5 rounded-full bg-rose-600 text-white font-black text-[10px] px-1.5 py-0.5 shadow-md leading-none">
                        −{discountPct}%
                      </span>
                    )}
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

      {/* FOOTER DEL RESTAURANTE (Wi-Fi, Redes Sociales e Identidad) */}
      <footer
        className={cn(
          "mt-8 mx-4 p-5 border text-center space-y-4 mb-4 transition-colors",
          isLight
            ? "bg-white/80 border-stone-200 text-stone-700 shadow-sm"
            : "bg-neutral-900/60 border-neutral-800 text-neutral-300 shadow-lg"
        )}
        style={{ borderRadius: "var(--card-radius)" }}
      >
        {/* Logotipo / Monograma & Nombre */}
        <div className="flex flex-col items-center justify-center space-y-1">
          {identity.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={identity.logoUrl}
              alt={restaurantTitle}
              className="w-10 h-10 rounded-xl object-contain border bg-white p-1 mb-1 shadow-sm"
            />
          ) : (
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg shadow-sm text-brand-foreground bg-brand mb-1"
              style={{ fontFamily: "var(--font-display-family)" }}
            >
              {monogramOf(restaurantTitle)}
            </div>
          )}
          <p
            className="font-extrabold text-sm tracking-wide"
            style={{ fontFamily: "var(--font-display-family)" }}
          >
            {restaurantTitle}
          </p>
          {identity.slogan && (
            <p className="text-xs text-muted-foreground italic">
              &ldquo;{identity.slogan}&rdquo;
            </p>
          )}
        </div>

        {/* Credenciales Wi-Fi */}
        {identity.wifiSsid && (
          <div
            className={cn(
              "inline-flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-xl border text-xs mx-auto",
              isLight
                ? "bg-stone-50 border-stone-200 text-stone-800"
                : "bg-neutral-950/80 border-neutral-800 text-neutral-200"
            )}
          >
            <WifiIcon className="w-3.5 h-3.5 text-brand shrink-0" />
            <span>
              Wi-Fi Clientes: <strong className={isLight ? "text-stone-900" : "text-white"}>{identity.wifiSsid}</strong>
            </span>
            {identity.wifiPassword && (
              <span className="text-muted-foreground">
                · Clave: <strong className={isLight ? "text-stone-900" : "text-white"}>{identity.wifiPassword}</strong>
              </span>
            )}
          </div>
        )}

        {/* Redes Sociales (Instagram & WhatsApp) */}
        {(identity.instagramHandle || identity.whatsappNumber) && (
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {identity.instagramHandle && (
              <a
                href={`https://instagram.com/${identity.instagramHandle.replace("@", "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-95",
                  isLight
                    ? "bg-pink-50 border-pink-200 text-pink-700 hover:bg-pink-100"
                    : "bg-pink-950/30 border-pink-500/30 text-pink-300 hover:bg-pink-900/40"
                )}
              >
                <span className="text-xs">📸</span>
                <span>@{identity.instagramHandle.replace("@", "")}</span>
              </a>
            )}

            {identity.whatsappNumber && (
              <a
                href={`https://wa.me/${identity.whatsappNumber.replace(/[^0-9]/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-95",
                  isLight
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                    : "bg-emerald-950/30 border-emerald-500/30 text-emerald-300 hover:bg-emerald-900/40"
                )}
              >
                <span className="text-xs">💬</span>
                <span>WhatsApp</span>
              </a>
            )}
          </div>
        )}

        <p className="text-[10px] text-muted-foreground pt-1">
          Menú digital interactivo impulsado por RestoHub
        </p>
      </footer>

      {/* BARRA FLOTANTE DE COMANDA (GLASSMORPHISM) */}
      {cartTotalItems > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-4 max-w-4xl mx-auto z-40 bg-gradient-to-t from-neutral-950 via-neutral-950/90 to-transparent">
          <button
            onClick={() => setIsCartOpen(true)}
            className="w-full bg-brand hover:bg-brand/90 text-brand-foreground font-black p-4 rounded-2xl shadow-2xl shadow-brand/30 flex items-center justify-between active:scale-[0.98] transition-all border border-brand/40"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex items-center justify-center w-7 h-7 rounded-full bg-brand-foreground text-brand text-xs font-black shadow-inner">
                {cartTotalItems}
              </span>
              <span className="text-sm font-black text-brand-foreground tracking-tight">
                Ver comanda de la Mesa {tableNumber}
              </span>
            </div>

            <div className="flex items-center gap-2 text-sm font-black">
              <span>{formatPrice(cartTotalAmount)} {currencyConfig.code}</span>
              <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
            </div>
          </button>
        </div>
      )}

      {/* MODAL / DRAWER DE REVISIÓN DE COMANDA */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-neutral-950/80 backdrop-blur-md flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4">
          <div
            style={{ borderRadius: "var(--card-radius)" }}
            className={cn(
              "border-t sm:border p-5 max-w-lg w-full mx-auto max-h-[85vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200",
              moodClasses.drawer
            )}
          >
            <div className={cn("flex items-center justify-between pb-3 border-b", isLight ? "border-stone-200" : "border-neutral-800")}>
              <div>
                <h2 className={cn("text-base font-bold flex items-center gap-2", isLight ? "text-stone-900" : "text-neutral-100")}>
                  <ShoppingBagIcon className="w-4 h-4 text-brand" />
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
                        <img
                          src={resolveDishImage(line.item, visual.image)}
                          onError={handleDishImgError(visual.image)}
                          alt={line.item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <h4 className={cn("text-xs font-bold truncate", isLight ? "text-stone-800" : "text-neutral-200")}>
                          {dishName(line.item)}
                        </h4>
                        {line.selectedModifiers && line.selectedModifiers.length > 0 && (
                          <p className="text-[10px] text-brand font-semibold truncate">
                            {line.selectedModifiers
                              .map((m) =>
                                m.priceDelta > 0
                                  ? `${m.optionName} (+${formatPrice(m.priceDelta)})`
                                  : m.optionName,
                              )
                              .join(" · ")}
                          </p>
                        )}
                        <span className={cn("text-xs font-black", isLight ? "text-brand-strong" : "text-brand")}>
                          {formatPrice(lineUnitPrice(line) * line.quantity)}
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
                          className="w-6 h-6 flex items-center justify-center rounded-lg bg-brand text-brand-foreground font-bold active:scale-90"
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
                          "w-full text-[11px] border rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-brand",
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
                  <div className={cn("p-2.5 rounded-2xl border space-y-1.5 my-2", isLight ? "bg-brand/10 border-brand/20" : "bg-brand/10 border-brand/20")}>
                    <p className={cn("text-xs font-black flex items-center gap-1", isLight ? "text-brand-strong" : "text-brand")}>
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
                              isLight ? "bg-white border-brand/20 hover:border-brand/40 shadow-xs" : "bg-neutral-900 border-neutral-800 hover:border-brand/50"
                            )}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={resolveDishImage(sug, sugVis.image)}
                              onError={handleDishImgError(sugVis.image)}
                              alt={sug.name}
                              className="w-8 h-8 rounded-lg object-cover flex-shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className={cn("text-[11px] font-bold truncate", isLight ? "text-stone-800" : "text-neutral-200")}>{sug.name}</p>
                              <span className="text-[10px] font-black text-brand">+{formatPrice(sug.price)} {currencyConfig.code}</span>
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
                <span className={cn("text-lg font-black", isLight ? "text-brand-strong" : "text-brand")}>
                  {formatPrice(cartTotalAmount)} {currencyConfig.code}
                </span>
              </div>

              <Button
                onClick={handleSendOrder}
                className="w-full h-12 bg-brand hover:bg-brand/90 text-brand-foreground font-black text-sm rounded-2xl shadow-lg shadow-brand/25 active:scale-95 transition-all"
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
            style={{ borderRadius: "var(--card-radius)" }}
            className={cn(
              "border-t sm:border p-5 max-w-lg w-full mx-auto max-h-[85vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200",
              moodClasses.drawer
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
                  {/* CONMUTADOR: CUENTA COMPLETA vs DIVIDIR POR PLATILLO */}
                  <div className="grid grid-cols-2 gap-1.5 rounded-2xl border p-1 bg-muted/20 border-border/70">
                    <button
                      type="button"
                      onClick={() => setBillSplitMode("FULL")}
                      className={cn(
                        "rounded-xl py-2 text-xs font-extrabold transition-all",
                        billSplitMode === "FULL"
                          ? "bg-brand text-brand-foreground shadow-xs"
                          : isLight
                          ? "text-stone-600 hover:text-stone-900"
                          : "text-neutral-400 hover:text-neutral-100",
                      )}
                    >
                      {t.fullBillTab}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillSplitMode("BY_ITEM")}
                      className={cn(
                        "rounded-xl py-2 text-xs font-extrabold transition-all",
                        billSplitMode === "BY_ITEM"
                          ? "bg-brand text-brand-foreground shadow-xs"
                          : isLight
                          ? "text-stone-600 hover:text-stone-900"
                          : "text-neutral-400 hover:text-neutral-100",
                      )}
                    >
                      ✂️ {t.splitByItemTab}
                    </button>
                  </div>

                  {billSplitMode === "BY_ITEM" && (
                    <p className={cn("text-[11px] font-medium", isLight ? "text-stone-600" : "text-neutral-400")}>
                      {t.selectItemsHint}
                    </p>
                  )}

                  <div className="space-y-2">
                    {tableOrderData.items.map((item) => {
                      const paidQty = item.paidQuantity ?? 0;
                      const remainingQty = Math.max(0, item.quantity - paidQty);
                      const pickedQty = Math.min(remainingQty, billSplitQtyByItem[item.id] ?? 0);
                      const isPaid = remainingQty === 0;
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs transition-colors",
                            isPaid && "opacity-60",
                            billSplitMode === "BY_ITEM" && pickedQty > 0
                              ? "border-brand bg-brand/10"
                              : isLight
                              ? "bg-stone-50 border-stone-200"
                              : "bg-neutral-950/60 border-neutral-800/80",
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className={cn("font-bold", isLight ? "text-stone-800" : "text-neutral-200", isPaid && "line-through")}>
                                {item.quantity}× {item.productName}
                              </p>
                              {isPaid ? (
                                <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-500">
                                  ✓ {t.paidBadge}
                                </span>
                              ) : paidQty > 0 ? (
                                <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-500">
                                  {remainingQty} {t.remainingLabel}
                                </span>
                              ) : null}
                            </div>
                            {item.modifiers && item.modifiers.length > 0 && (
                              <p className="text-[10px] text-brand font-semibold">
                                {item.modifiers.map((m) => m.optionName).join(" · ")}
                              </p>
                            )}
                            {item.notes && (
                              <p className={cn("text-[10px] italic", isLight ? "text-stone-500" : "text-neutral-400")}>
                                Nota: {item.notes}
                              </p>
                            )}
                          </div>

                          {billSplitMode === "BY_ITEM" && !isPaid ? (
                            <div className="flex items-center gap-2 shrink-0">
                              <div className={cn("inline-flex items-center gap-1 rounded-xl border p-0.5", isLight ? "bg-white border-stone-300" : "bg-neutral-900 border-neutral-700")}>
                                <button
                                  type="button"
                                  aria-label={`Quitar 1 ${item.productName}`}
                                  onClick={() =>
                                    setBillSplitQtyByItem((prev) => ({
                                      ...prev,
                                      [item.id]: Math.max(0, (prev[item.id] ?? 0) - 1),
                                    }))
                                  }
                                  className="size-6 flex items-center justify-center rounded-lg hover:bg-muted font-bold"
                                >
                                  <MinusIcon className="w-3 h-3" />
                                </button>
                                <span className="min-w-[26px] text-center font-mono font-bold text-[11px]">
                                  {pickedQty}/{remainingQty}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Elegir 1 ${item.productName}`}
                                  onClick={() =>
                                    setBillSplitQtyByItem((prev) => ({
                                      ...prev,
                                      [item.id]: Math.min(remainingQty, (prev[item.id] ?? 0) + 1),
                                    }))
                                  }
                                  className="size-6 flex items-center justify-center rounded-lg bg-brand text-brand-foreground font-bold"
                                >
                                  <PlusIcon className="w-3 h-3" />
                                </button>
                              </div>
                              <span className={cn("font-extrabold min-w-[60px] text-right", isLight ? "text-stone-900" : "text-neutral-100")}>
                                {formatPrice(item.unitPrice * (pickedQty > 0 ? pickedQty : remainingQty))}
                              </span>
                            </div>
                          ) : (
                            <span className={cn("font-extrabold shrink-0", isLight ? "text-stone-900" : "text-neutral-100")}>
                              {formatPrice(item.unitPrice * item.quantity)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* SELECCIÓN DE PROPINA CONFIGURABLE */}
                  <div className="pt-2">
                    <p className={cn("text-xs mb-1.5 font-medium", isLight ? "text-stone-600" : "text-neutral-400")}>
                      {t.voluntaryTip}
                    </p>
                    <div
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: `repeat(${tipOptions.length}, minmax(0, 1fr))` }}
                    >
                      {tipOptions.map((pct) => (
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

              {/* INVITACIÓN A RESEÑAS EN GOOGLE MAPS (QR + BOTÓN DIRECTO) */}
              {reviewsUrl && (
                <div
                  data-testid="diner-google-reviews-card"
                  className={cn(
                    "mt-3 rounded-2xl border p-3.5 flex items-center gap-3",
                    isLight
                      ? "bg-amber-50/80 border-amber-200 text-stone-900"
                      : "bg-amber-500/10 border-amber-500/30 text-neutral-100",
                  )}
                >
                  {reviewsQrDataUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={reviewsQrDataUrl}
                      alt="Código QR para calificar en Google"
                      className="size-16 rounded-xl border border-amber-200 bg-white p-1 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-extrabold flex items-center gap-1">
                      <StarIcon className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                      ¡Califícanos en Google!
                    </p>
                    <p className={cn("text-[11px] leading-snug", isLight ? "text-stone-600" : "text-neutral-300")}>
                      ¿Disfrutaste tu visita? Tu reseña nos ayuda muchísimo.
                    </p>
                    <a
                      href={reviewsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-brand hover:underline pt-0.5"
                    >
                      Dejar reseña ahora
                      <ExternalLinkIcon className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>

            {tableOrderData && tableOrderData.items.length > 0 && (
              <div className={cn("pt-3 border-t space-y-3", isLight ? "border-stone-200" : "border-neutral-800")}>
                {/* Validación de cupón de descuento */}
                <div className={cn("rounded-xl border p-2.5 space-y-1.5", isLight ? "border-stone-200 bg-stone-50" : "border-neutral-800 bg-neutral-900/60")}>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold">
                    <TagIcon className="w-3.5 h-3.5 text-brand" />
                    <span>{menuLang === "en" ? "Have a promo code?" : "¿Tienes un cupón?"}</span>
                  </div>
                  {appliedBillCoupon?.valid ? (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs">
                      <span className="font-mono font-bold text-emerald-500">
                        {appliedBillCoupon.code} · -{formatPrice(billDiscount)}
                      </span>
                      <button
                        type="button"
                        aria-label="Quitar cupón"
                        onClick={() => {
                          setAppliedBillCoupon(null);
                          setBillCouponInput("");
                          setBillCouponError(null);
                        }}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <XIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-1.5">
                      <Input
                        aria-label={menuLang === "en" ? "Coupon code" : "Código de cupón"}
                        value={billCouponInput}
                        onChange={(e) => setBillCouponInput(e.target.value.toUpperCase())}
                        placeholder="BIENVENIDO15"
                        className="h-8 font-mono text-xs uppercase"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!billCouponInput.trim() || validatingBillCoupon}
                        onClick={handleValidateBillCoupon}
                        className="h-8 px-2.5 text-xs font-bold shrink-0"
                      >
                        {validatingBillCoupon ? "…" : menuLang === "en" ? "Apply" : "Aplicar"}
                      </Button>
                    </div>
                  )}
                  {billCouponError && (
                    <p className="text-[11px] font-semibold text-destructive">{billCouponError}</p>
                  )}
                </div>

                <div className="space-y-1 text-xs">
                  <div className={cn("flex justify-between", isLight ? "text-stone-600" : "text-neutral-400")}>
                    <span>{t.subtotal}</span>
                    <span>{formatPrice(effectiveBillSubtotal)} {currencyConfig.code}</span>
                  </div>
                  {billDiscount > 0 && (
                    <div className="flex justify-between font-bold text-emerald-500">
                      <span>{menuLang === "en" ? "Coupon" : "Cupón"} ({appliedBillCoupon?.code})</span>
                      <span>-{formatPrice(billDiscount)} {currencyConfig.code}</span>
                    </div>
                  )}
                  <div className={cn("flex justify-between", isLight ? "text-stone-600" : "text-neutral-400")}>
                    <span>{t.tip} ({billTipPercent}%):</span>
                    <span>
                      {formatPrice((billNetSubtotal * billTipPercent) / 100)} {currencyConfig.code}
                    </span>
                  </div>
                  <div className={cn("flex justify-between text-sm font-bold pt-1 border-t", isLight ? "border-stone-200 text-stone-900" : "border-neutral-800/60 text-neutral-100")}>
                    <span>{t.totalWithTip}</span>
                    <span className="text-[#009ee3] font-black">
                      {formatPrice(billNetSubtotal * (1 + billTipPercent / 100))} {currencyConfig.code}
                    </span>
                  </div>
                </div>

                <Button
                  disabled={
                    effectiveBillSubtotal <= 0 ||
                    (billSplitMode === "BY_ITEM" && billSelectedItems.length === 0)
                  }
                  onClick={() => setIsMpModalOpen(true)}
                  className="w-full h-12 bg-[#009ee3] hover:bg-[#009ee3]/90 text-white font-extrabold text-sm rounded-2xl shadow-lg shadow-[#009ee3]/20 active:scale-95 transition-all gap-2 disabled:opacity-50"
                >
                  <CreditCardIcon className="w-4 h-4" />
                  {billSplitMode === "BY_ITEM" ? t.payMyShareMp : t.payWithMp}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE TARJETA DE SELLOS DIGITAL (LEALTAD SIN APP) */}
      <LoyaltyCardModal
        slug={slug}
        restaurantName={restaurantTitle}
        isOpen={isLoyaltyOpen}
        onClose={() => setIsLoyaltyOpen(false)}
        lang={menuLang}
        defaultStampsTarget={catalogMeta?.loyaltyStampsTarget ?? 6}
        defaultRewardTitle={catalogMeta?.loyaltyRewardTitle ?? "Postre o bebida de cortesía"}
      />

      {/* MODAL DE QR MERCADO PAGO (CUENTA COMPLETA O DIVISIÓN POR PLATILLO) */}
      <MercadoPagoQrModal
        orderId={tableOrderData?.id || ""}
        tipPercent={billTipPercent}
        isOpen={isMpModalOpen}
        onClose={() => setIsMpModalOpen(false)}
        selectedItems={billSplitMode === "BY_ITEM" ? billSelectedItems : undefined}
        onPaid={async () => {
          if (billSplitMode === "BY_ITEM") {
            setBillSplitQtyByItem({});
            try {
              const refreshed = await api.get<OrderResponse>(
                endpoints.publicMenu.tableOrder(slug, tableNumber),
              );
              setTableOrderData(refreshed);
              toast.success("¡Tu parte de la cuenta fue pagada con éxito!");
            } catch {
              setActiveOrder(null);
              setTableOrderData(null);
              setIsBillOpen(false);
              toast.success("¡Cuenta de la mesa liquidada por completo!");
            }
          } else {
            setActiveOrder(null);
            setTableOrderData(null);
            setIsBillOpen(false);
            toast.success("¡Tu comanda fue cobrada con Mercado Pago con éxito!");
          }
        }}
        publicSlug={slug}
        publicTableNumber={tableNumber}
      />

      {/* MODAL / SHEET DE DETALLE DE PLATILLO (QUICK VIEW CULINARIO + MODIFICADORES) */}
      {selectedDetailItem && (() => {
        const visual = getFoodVisual(selectedDetailItem.name, selectedDetailItem.categoryName);
        const detailDiscount = getDiscountPercent(selectedDetailItem.price, selectedDetailItem.originalPrice);
        const pairings = getSmartPairings(selectedDetailItem, menuItems, cart.map((c) => c.item.id));
        const detailModifiersExtra = (selectedDetailItem.modifierGroups ?? []).reduce((sum, grp) => {
          return (
            sum +
            grp.options
              .filter((o) => detailSelectedOptionIds.includes(o.id))
              .reduce((acc, o) => acc + Number(o.priceDelta ?? 0), 0)
          );
        }, 0);
        const detailUnitPrice = selectedDetailItem.price + detailModifiersExtra;
        return (
          <div className="fixed inset-0 z-50 bg-neutral-950/80 backdrop-blur-md flex flex-col justify-end sm:items-center sm:justify-center p-0 sm:p-4">
            <div
              style={{ borderRadius: "var(--card-radius)" }}
              className={cn(
                "border-t sm:border max-w-lg w-full mx-auto max-h-[90vh] flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom duration-200",
                moodClasses.drawer
              )}
            >
              {/* IMAGEN DE ALTA DEFINICIÓN DEL PLATILLO */}
              <div className="relative h-56 sm:h-64 w-full bg-neutral-950 flex-shrink-0 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveDishImage(selectedDetailItem, visual.image)}
                  onError={handleDishImgError(visual.image)}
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

                <div className="absolute top-3.5 left-3.5 right-14 flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black px-2.5 py-1 rounded-full bg-brand text-brand-foreground flex items-center gap-1 shadow-md">
                    <span>{visual.emoji}</span>
                    <span>{visual.badge || "Especialidad"}</span>
                  </span>
                  {detailDiscount !== null && (
                    <span className="text-xs font-black px-2.5 py-1 rounded-full bg-rose-600 text-white shadow-md">
                      −{detailDiscount}% OFF
                    </span>
                  )}
                  {visual.prepTime && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-neutral-900/80 backdrop-blur text-neutral-300 border border-neutral-700/60 flex items-center gap-1">
                      <span>⏱️</span>
                      <span>~{visual.prepTime}</span>
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3 left-4 right-4">
                  <span className="text-xs font-semibold text-brand uppercase tracking-wider">
                    {localizedText(menuLang, selectedDetailItem.categoryName, selectedDetailItem.categoryNameEn)}
                  </span>
                  <h3 className="text-xl sm:text-2xl font-black text-white leading-tight mt-0.5 drop-shadow">
                    {dishName(selectedDetailItem)}
                  </h3>
                </div>
              </div>

              {/* CONTENIDO Y PERSONALIZACIÓN */}
              <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-4">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span className={cn("text-2xl font-black", isLight ? "text-brand-strong" : "text-brand")}>
                      {formatPrice(selectedDetailItem.price)} {currencyConfig.code}
                    </span>
                    {detailDiscount !== null && selectedDetailItem.originalPrice != null && (
                      <>
                        <span className={cn("text-sm line-through tabular-nums", isLight ? "text-stone-400" : "text-neutral-500")}>
                          {formatPrice(selectedDetailItem.originalPrice)}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                          Ahorras {formatPrice(selectedDetailItem.originalPrice - selectedDetailItem.price)}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(selectedDetailItem.featured || selectedDetailItem.popular) && (
                      <span className="text-xs font-bold text-brand bg-brand/15 border border-brand/30 px-2 py-0.5 rounded-lg flex items-center gap-1">
                        <SparklesIcon className="w-3 h-3" /> Del Chef
                      </span>
                    )}
                    {selectedDetailItem.isNew && (
                      <span className="text-xs font-bold text-violet-600 dark:text-violet-300 bg-violet-500/15 border border-violet-500/30 px-2 py-0.5 rounded-lg">
                        ✨ Nuevo
                      </span>
                    )}
                    {selectedDetailItem.spicy && (
                      <span className="text-xs font-bold text-red-500 bg-red-500/15 border border-red-500/30 px-2 py-0.5 rounded-lg flex items-center gap-1">
                        <FlameIcon className="w-3 h-3" /> Picante
                      </span>
                    )}
                    {selectedDetailItem.vegetarian && (
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-lg">
                        🌱 Vegetariano
                      </span>
                    )}
                    {selectedDetailItem.glutenFree && (
                      <span className="text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-lg">
                        🌾 Sin gluten
                      </span>
                    )}
                  </div>
                </div>

                <p className={cn("text-sm leading-relaxed", isLight ? "text-stone-600" : "text-neutral-300")}>
                  {dishDesc(selectedDetailItem) || "Elaborado con ingredientes frescos de la más alta calidad, preparado al momento para garantizar el mejor sabor y temperatura."}
                </p>

                {/* MODIFICADORES Y EXTRAS CON COSTO */}
                {selectedDetailItem.modifierGroups && selectedDetailItem.modifierGroups.length > 0 && (
                  <div className="space-y-3" data-testid="dish-modifiers-picker">
                    {selectedDetailItem.modifierGroups.map((group) => (
                      <div
                        key={group.id}
                        className={cn(
                          "rounded-2xl border p-3 space-y-2",
                          isLight ? "bg-stone-50/80 border-stone-200" : "bg-neutral-950/60 border-neutral-800",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className={cn("text-xs font-extrabold", isLight ? "text-stone-900" : "text-neutral-100")}>
                            {localizedText(menuLang, group.name, group.nameEn)}
                          </p>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-muted-foreground">
                              {group.multiSelect
                                ? group.maxSelect
                                  ? t.chooseUpTo(group.maxSelect)
                                  : t.optionalBadge
                                : t.chooseOne}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[10px] font-bold",
                                group.required
                                  ? "bg-brand/15 text-brand"
                                  : isLight
                                  ? "bg-stone-200 text-stone-600"
                                  : "bg-neutral-800 text-neutral-400",
                              )}
                            >
                              {group.required ? t.requiredBadge : t.optionalBadge}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {group.options.map((opt) => {
                            const selected = detailSelectedOptionIds.includes(opt.id);
                            const delta = Number(opt.priceDelta ?? 0);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => toggleDetailModifierOption(group, opt.id)}
                                className={cn(
                                  "rounded-xl border px-3 py-1.5 text-xs font-bold transition-all flex items-center gap-1.5 active:scale-95",
                                  selected
                                    ? "border-brand bg-brand text-brand-foreground shadow-xs"
                                    : isLight
                                    ? "border-stone-200 bg-white text-stone-700 hover:border-brand/50"
                                    : "border-neutral-800 bg-neutral-900 text-neutral-300 hover:border-brand/50",
                                )}
                              >
                                <span>{localizedText(menuLang, opt.name, opt.nameEn)}</span>
                                {delta > 0 && (
                                  <span
                                    className={cn(
                                      "font-mono text-[10px]",
                                      selected ? "text-brand-foreground/90" : "text-brand",
                                    )}
                                  >
                                    +{formatPrice(delta)}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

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
                                ? "bg-brand/20 border-brand text-brand-strong dark:text-brand font-bold scale-[1.02]"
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
                      "w-full text-xs border rounded-xl px-3 py-2 focus:outline-none focus:border-brand",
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
                                ? "bg-stone-50 border-stone-200 hover:border-brand/50"
                                : "bg-neutral-950/80 border-neutral-800 hover:border-brand/40"
                            )}
                          >
                            <div className="relative w-full h-14 rounded-xl overflow-hidden bg-neutral-800 mb-1.5 flex-shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={resolveDishImage(suggested, sugVisual.image)}
                                onError={handleDishImgError(sugVisual.image)}
                                alt={suggested.name}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute bottom-0.5 right-1 text-xs filter drop-shadow">{sugVisual.emoji}</span>
                            </div>
                            <p className={cn("text-[11px] font-bold line-clamp-1", isLight ? "text-stone-800" : "text-neutral-200")}>
                              {suggested.name}
                            </p>
                            <div className="mt-1 flex items-center justify-between">
                              <span className={cn("text-[11px] font-black", isLight ? "text-brand-strong" : "text-brand")}>
                                {formatPrice(suggested.price)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddToCart(suggested)}
                                className={cn(
                                  "text-[10px] font-extrabold px-1.5 py-0.5 rounded-lg active:scale-95 transition-all",
                                  sugInCart
                                    ? "bg-emerald-500 text-neutral-950"
                                    : "bg-brand hover:bg-brand/90 text-brand-foreground"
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
                  <span className={cn("text-sm font-black px-2 min-w-[24px] text-center", isLight ? "text-brand-strong" : "text-brand")}>
                    {detailQty}
                  </span>
                  <button
                    onClick={() => setDetailQty((q) => Math.min(99, q + 1))}
                    className="w-8 h-8 flex items-center justify-center rounded-xl bg-brand hover:bg-brand/90 text-brand-foreground active:scale-90 font-black"
                  >
                    <PlusIcon className="w-4 h-4" />
                  </button>
                </div>

                <Button
                  onClick={handleAddDetailToCart}
                  className="flex-1 h-12 bg-brand hover:bg-brand/90 text-brand-foreground font-black text-sm rounded-2xl shadow-lg shadow-brand/25 active:scale-95 transition-all flex items-center justify-between px-4"
                >
                  <span>{t.addToOrder}</span>
                  <span className="bg-neutral-950/20 px-2.5 py-1 rounded-xl text-xs font-black">
                    {formatPrice(detailUnitPrice * detailQty)} {currencyConfig.code}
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
