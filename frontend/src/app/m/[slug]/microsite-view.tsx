"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  BikeIcon,
  CalendarClockIcon,
  CameraIcon,
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  FlameIcon,
  GiftIcon,
  LanguagesIcon,
  MapPinIcon,
  MinusIcon,
  MoonIcon,
  PhoneIcon,
  PlusIcon,
  QrCodeIcon,
  SearchIcon,
  Share2Icon,
  ShoppingBagIcon,
  SparklesIcon,
  StarIcon,
  SunIcon,
  TagIcon,
  Trash2Icon,
  UtensilsCrossedIcon,
  WifiIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoyaltyCardModal } from "@/components/shared/loyalty-card-modal";
import { MercadoPagoQrModal } from "@/components/shared/mercadopago-qr-modal";
import { SeasonalBanner } from "@/components/shared/seasonal-banner";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { getCategoryEmoji, getFoodVisual } from "@/lib/food-images";
import { formatCurrency, getCurrencyConfig } from "@/lib/format";
import { MENU_COPY, localizedText, type MenuLanguage } from "@/lib/menu-i18n";
import { evaluateOpenStatus } from "@/lib/opening-hours";
import { identityStyle, monogramOf, resolveIdentity } from "@/lib/tenant-theme";
import type {
  CouponValidationResponse,
  CreateReservationRequest,
  CreateTakeoutOrderRequest,
  CurrencyCode,
  OrderItemModifier,
  OrderResponse,
  ProductModifierGroup,
  ReservationEntryType,
  ReservationResponse,
  SeasonalThemeId,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PublicCatalogProduct {
  id: string;
  name: string;
  nameEn?: string | null;
  description?: string | null;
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
}

export interface PublicMicrositeCatalog {
  restaurantName: string;
  slug: string;
  categories: {
    id: string;
    name: string;
    nameEn?: string | null;
    availableFrom?: string | null;
    availableUntil?: string | null;
  }[];
  products: PublicCatalogProduct[];
  brandHue?: number;
  brandChroma?: number;
  brandHueDark?: number;
  brandChromaDark?: number;
  themeMode?: "light" | "dark";
  displayFont?: "serif" | "grotesk" | "sans" | "playfair" | "outfit" | "cinzel";
  menuLayout?: "grid" | "editorial" | "bistro";
  cornerRadius?: "organic" | "classic" | "sharp";
  surfaceMood?: "neutral" | "warm_paper" | "obsidian";
  slogan?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  promoBannerText?: string | null;
  instagramHandle?: string | null;
  whatsappNumber?: string | null;
  wifiSsid?: string | null;
  wifiPassword?: string | null;
  storyText?: string | null;
  openingHours?: string | null;
  address?: string | null;
  googleMapsUrl?: string | null;
  phoneNumber?: string | null;
  activeTables?: number[];
  timezone?: string | null;
  googleReviewsUrl?: string | null;
  currencyCode?: CurrencyCode | null;
  tipPresets?: string | null;
  seasonalTheme?: SeasonalThemeId | null;
  pickupEnabled?: boolean;
  deliveryEnabled?: boolean;
  deliveryFee?: number;
  bilingualMenuEnabled?: boolean;
  reservationsEnabled?: boolean;
  loyaltyEnabled?: boolean;
  loyaltyStampsTarget?: number;
  loyaltyRewardTitle?: string;
}

export interface MicrositeViewProps {
  slug: string;
  initialCatalog?: PublicMicrositeCatalog | null;
  /** Permite fijar la hora en pruebas unitarias para validar el estado Abierto/Cerrado. */
  now?: Date;
}

interface MappedDish {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryNameEn: string | null;
  name: string;
  nameEn: string | null;
  description: string;
  descriptionEn: string | null;
  price: number;
  imageUrl: string | null;
  originalPrice: number | null;
  featured: boolean;
  spicy: boolean;
  vegetarian: boolean;
  glutenFree: boolean;
  isNew: boolean;
  modifierGroups: ProductModifierGroup[];
  soldOut: boolean;
}

interface TakeoutCartItem {
  cartKey: string;
  dish: MappedDish;
  quantity: number;
  selectedModifiers: OrderItemModifier[];
  modifierOptionIds: string[];
  unitPrice: number;
  notes: string;
}

const TAKEOUT_FOLIO_STORAGE_PREFIX = "resto_takeout_folio_";

function getDiscountPercent(price: number, originalPrice?: number | null): number | null {
  if (originalPrice == null || !Number.isFinite(originalPrice) || originalPrice <= price) {
    return null;
  }
  const pct = Math.round(((originalPrice - price) / originalPrice) * 100);
  return pct >= 1 ? pct : null;
}

function resolveDishImage(imageUrl: string | null | undefined, fallback: string): string {
  const trimmed = imageUrl?.trim();
  return trimmed ? trimmed : fallback;
}

function handleImgFallback(fallback: string) {
  return (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.dataset.fallbackApplied === "1") return;
    img.dataset.fallbackApplied = "1";
    img.src = fallback;
  };
}

export function MicrositeView({ slug, initialCatalog = null, now }: MicrositeViewProps) {
  const router = useRouter();
  const [catalog, setCatalog] = useState<PublicMicrositeCatalog | null>(initialCatalog);
  const [isLoading, setIsLoading] = useState<boolean>(!initialCatalog);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [themeMode, setThemeMode] = useState<"light" | "dark">(
    initialCatalog?.themeMode === "dark" ? "dark" : "light",
  );
  const [isPromoDismissed, setIsPromoDismissed] = useState(false);
  const [clockTick, setClockTick] = useState<Date>(() => now ?? new Date());

  // Filtros de la carta pública exploratoria + Menú Bilingüe
  const [lang, setLang] = useState<MenuLanguage>("es");
  const copy = MENU_COPY[lang];
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [dietaryFilter, setDietaryFilter] = useState<
    "ALL" | "FEATURED" | "OFFERS" | "VEGETARIAN" | "SPICY" | "GLUTEN_FREE"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedDish, setSelectedDish] = useState<MappedDish | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [manualTable, setManualTable] = useState<string>("");

  // Estado de Quick View para modificadores y pedido para llevar / domicilio
  const [quickSelectedOptions, setQuickSelectedOptions] = useState<Record<string, string[]>>({});
  const [quickQty, setQuickQty] = useState<number>(1);
  const [quickNotes, setQuickNotes] = useState<string>("");

  // Carrito y checkout de Pick-up / Domicilio
  const [takeoutCart, setTakeoutCart] = useState<TakeoutCartItem[]>([]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState<boolean>(false);
  const [orderType, setOrderType] = useState<"PICKUP" | "DELIVERY">(
    initialCatalog?.pickupEnabled === false && initialCatalog?.deliveryEnabled ? "DELIVERY" : "PICKUP",
  );
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [deliveryAddress, setDeliveryAddress] = useState<string>("");
  const [pickupNotes, setPickupNotes] = useState<string>("");
  const [isSubmittingTakeout, setIsSubmittingTakeout] = useState<boolean>(false);

  // Seguimiento en vivo de pedido activo + pago Mercado Pago
  const [activeTakeout, setActiveTakeout] = useState<OrderResponse | null>(null);
  const [isTakeoutMpOpen, setIsTakeoutMpOpen] = useState<boolean>(false);

  // Reservaciones en línea y Lista de Espera (Waitlist)
  const [isReservationOpen, setIsReservationOpen] = useState<boolean>(false);
  const [reservationType, setReservationType] = useState<ReservationEntryType>("RESERVATION");
  const [resName, setResName] = useState<string>("");
  const [resPhone, setResPhone] = useState<string>("");
  const [resPartySize, setResPartySize] = useState<string>("2");
  const [resDate, setResDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [resTime, setResTime] = useState<string>("20:00");
  const [resNotes, setResNotes] = useState<string>("");
  const [isSubmittingRes, setIsSubmittingRes] = useState<boolean>(false);
  const [confirmedReservation, setConfirmedReservation] = useState<ReservationResponse | null>(null);

  // Bloque 3: Tarjeta de sellos digital y cupón en pedidos Para Llevar / Domicilio
  const [isLoyaltyOpen, setIsLoyaltyOpen] = useState<boolean>(false);
  const [takeoutCouponInput, setTakeoutCouponInput] = useState<string>("");
  const [appliedTakeoutCoupon, setAppliedTakeoutCoupon] = useState<CouponValidationResponse | null>(null);
  const [takeoutCouponError, setTakeoutCouponError] = useState<string | null>(null);
  const [isValidatingTakeoutCoupon, setIsValidatingTakeoutCoupon] = useState<boolean>(false);

  // Refrescar el estado "Abierto ahora" cada minuto en vivo
  useEffect(() => {
    if (now) return;
    const id = setInterval(() => setClockTick(new Date()), 60_000);
    return () => clearInterval(id);
  }, [now]);

  // Si no llegó SSR o para mantener datos frescos en cliente
  useEffect(() => {
    if (initialCatalog) return;
    let active = true;
    async function load() {
      try {
        setIsLoading(true);
        const data = await api.get<PublicMicrositeCatalog>(endpoints.publicMenu.catalog(slug));
        if (!active) return;
        setCatalog(data);
        if (data?.themeMode === "dark" || data?.themeMode === "light") {
          setThemeMode(data.themeMode);
        }
        if (data?.pickupEnabled === false && data?.deliveryEnabled) {
          setOrderType("DELIVERY");
        }
      } catch {
        if (active) setNotFound(true);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slug, initialCatalog]);

  const pickupEnabled = Boolean(catalog?.pickupEnabled);
  const deliveryEnabled = Boolean(catalog?.deliveryEnabled);
  const deliveryFee = Number(catalog?.deliveryFee ?? 0);
  const canOrderTakeout = pickupEnabled || deliveryEnabled;

  // Recuperar folio de seguimiento guardado en localStorage al cargar
  useEffect(() => {
    if (typeof window === "undefined" || !canOrderTakeout) return;
    const savedFolio = window.localStorage.getItem(`${TAKEOUT_FOLIO_STORAGE_PREFIX}${slug}`);
    if (!savedFolio) return;
    let active = true;
    api
      .get<OrderResponse>(endpoints.publicMenu.takeoutOrderStatus(slug, savedFolio))
      .then((order) => {
        if (!active) return;
        if (order.status === "CANCELED") {
          window.localStorage.removeItem(`${TAKEOUT_FOLIO_STORAGE_PREFIX}${slug}`);
          return;
        }
        setActiveTakeout(order);
      })
      .catch(() => {
        if (active) {
          window.localStorage.removeItem(`${TAKEOUT_FOLIO_STORAGE_PREFIX}${slug}`);
        }
      });
    return () => {
      active = false;
    };
  }, [slug, canOrderTakeout]);

  const refreshActiveTakeout = useCallback(async () => {
    if (!activeTakeout?.folio) return;
    try {
      const updated = await api.get<OrderResponse>(
        endpoints.publicMenu.takeoutOrderStatus(slug, activeTakeout.folio),
      );
      setActiveTakeout(updated);
    } catch {
      // Silencioso en polling
    }
  }, [slug, activeTakeout?.folio]);

  // Polling cada 5s mientras el pedido para llevar / domicilio siga activo
  useEffect(() => {
    if (!activeTakeout || activeTakeout.status === "PAID" || activeTakeout.status === "CANCELED") {
      return;
    }
    const id = setInterval(() => {
      void refreshActiveTakeout();
    }, 5_000);
    return () => clearInterval(id);
  }, [activeTakeout, refreshActiveTakeout]);

  const identity = useMemo(() => resolveIdentity(catalog ?? slug), [catalog, slug]);
  const themeStyle = useMemo(() => identityStyle(identity), [identity]);
  const currencyConfig = useMemo(
    () => getCurrencyConfig(catalog?.currencyCode ?? identity.currencyCode),
    [catalog?.currencyCode, identity.currencyCode],
  );
  const formatPrice = (amount: number) => formatCurrency(amount, currencyConfig.code);
  const isLight = themeMode === "light";

  // Sincronizar variables de marca en <html> para cascada CSS perfecta en móvil y escritorio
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

  const displayName = catalog?.restaurantName || slug.replace(/-/g, " ");

  const dishes = useMemo<MappedDish[]>(() => {
    if (!catalog) return [];
    const catMap = new Map(
      (catalog.categories || []).map((c) => [c.id, { name: c.name, nameEn: c.nameEn ?? null }]),
    );
    return (catalog.products || []).map((p) => {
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
        featured: Boolean(p.featured),
        spicy: Boolean(p.spicy),
        vegetarian: Boolean(p.vegetarian),
        glutenFree: Boolean(p.glutenFree),
        isNew: Boolean(p.isNew),
        modifierGroups: Array.isArray(p.modifierGroups) ? p.modifierGroups : [],
        soldOut: Boolean(p.soldOut),
      };
    });
  }, [catalog]);

  const hasBilingualContent = useMemo(() => {
    if (catalog?.bilingualMenuEnabled) return true;
    if ((catalog?.categories ?? []).some((c) => Boolean(c.nameEn?.trim()))) return true;
    return dishes.some((d) => Boolean(d.nameEn?.trim() || d.descriptionEn?.trim()));
  }, [catalog?.bilingualMenuEnabled, catalog?.categories, dishes]);

  const openDishQuickView = (dish: MappedDish) => {
    setSelectedDish(dish);
    setQuickQty(1);
    setQuickNotes("");
    const defaults: Record<string, string[]> = {};
    for (const group of dish.modifierGroups) {
      if (group.required && group.options.length > 0) {
        defaults[group.id] = [group.options[0].id];
      } else {
        defaults[group.id] = [];
      }
    }
    setQuickSelectedOptions(defaults);
  };

  const toggleQuickModifierOption = (group: ProductModifierGroup, optionId: string) => {
    setQuickSelectedOptions((prev) => {
      const current = prev[group.id] ?? [];
      if (!group.multiSelect) {
        if (current.includes(optionId) && !group.required) {
          return { ...prev, [group.id]: [] };
        }
        return { ...prev, [group.id]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [group.id]: current.filter((id) => id !== optionId) };
      }
      if (group.maxSelect && group.maxSelect > 0 && current.length >= group.maxSelect) {
        toast.info(
          lang === "en"
            ? `You can choose up to ${group.maxSelect} options in ${localizedText(lang, group.name, group.nameEn)}.`
            : `Máximo ${group.maxSelect} opciones en ${group.name}.`,
        );
        return prev;
      }
      return { ...prev, [group.id]: [...current, optionId] };
    });
  };

  const quickViewExtraPrice = useMemo(() => {
    if (!selectedDish) return 0;
    let extra = 0;
    for (const group of selectedDish.modifierGroups) {
      const picked = new Set(quickSelectedOptions[group.id] ?? []);
      for (const opt of group.options) {
        if (picked.has(opt.id)) extra += Number(opt.priceDelta || 0);
      }
    }
    return extra;
  }, [selectedDish, quickSelectedOptions]);

  const addDishToTakeoutCart = (
    dish: MappedDish,
    quantity: number,
    selectedModifiers: OrderItemModifier[],
    modifierOptionIds: string[],
    notes: string,
  ) => {
    const extraPrice = selectedModifiers.reduce((acc, m) => acc + Number(m.priceDelta || 0), 0);
    const unitPrice = dish.price + extraPrice;
    const sortedIds = [...modifierOptionIds].sort().join(",");
    const trimmedNotes = notes.trim();
    const cartKey = `${dish.id}|${sortedIds}|${trimmedNotes}`;

    setTakeoutCart((prev) => {
      const existing = prev.find((it) => it.cartKey === cartKey);
      if (existing) {
        return prev.map((it) =>
          it.cartKey === cartKey ? { ...it, quantity: it.quantity + quantity } : it,
        );
      }
      return [
        ...prev,
        {
          cartKey,
          dish,
          quantity,
          selectedModifiers,
          modifierOptionIds,
          unitPrice,
          notes: trimmedNotes,
        },
      ];
    });
    toast.success(
      lang === "en"
        ? `Added ${localizedText(lang, dish.name, dish.nameEn)} to your order`
        : `${dish.name} agregado a tu pedido`,
    );
  };

  const handleQuickViewAddToTakeout = () => {
    if (!selectedDish) return;
    const missingRequired = selectedDish.modifierGroups.find(
      (g) => g.required && (quickSelectedOptions[g.id]?.length ?? 0) === 0,
    );
    if (missingRequired) {
      toast.error(
        lang === "en"
          ? `Please select an option for ${localizedText(lang, missingRequired.name, missingRequired.nameEn)}`
          : `Selecciona una opción en "${missingRequired.name}"`,
      );
      return;
    }

    const pickedModifiers: OrderItemModifier[] = [];
    const pickedIds: string[] = [];
    for (const group of selectedDish.modifierGroups) {
      const pickedSet = new Set(quickSelectedOptions[group.id] ?? []);
      for (const opt of group.options) {
        if (pickedSet.has(opt.id)) {
          pickedIds.push(opt.id);
          pickedModifiers.push({
            groupName: group.name,
            optionName: opt.name,
            priceDelta: Number(opt.priceDelta || 0),
          });
        }
      }
    }

    addDishToTakeoutCart(selectedDish, quickQty, pickedModifiers, pickedIds, quickNotes);
    setSelectedDish(null);
  };

  const takeoutCartCount = useMemo(
    () => takeoutCart.reduce((sum, it) => sum + it.quantity, 0),
    [takeoutCart],
  );
  const takeoutSubtotal = useMemo(
    () => takeoutCart.reduce((sum, it) => sum + it.unitPrice * it.quantity, 0),
    [takeoutCart],
  );
  const activeDeliveryFee = orderType === "DELIVERY" && deliveryEnabled ? deliveryFee : 0;
  const takeoutDiscount = appliedTakeoutCoupon?.valid
    ? Math.min(takeoutSubtotal, Number(appliedTakeoutCoupon.discountAmount) || 0)
    : 0;
  const takeoutTotal = Math.max(0, takeoutSubtotal - takeoutDiscount) + activeDeliveryFee;

  const handleValidateTakeoutCoupon = async () => {
    const code = takeoutCouponInput.trim();
    if (!code || takeoutSubtotal <= 0) return;
    setIsValidatingTakeoutCoupon(true);
    setTakeoutCouponError(null);
    try {
      const res = await api.post<CouponValidationResponse>(
        endpoints.publicMenu.validateCoupon(slug),
        { code, subtotal: takeoutSubtotal },
      );
      if (res.valid) {
        setAppliedTakeoutCoupon(res);
        setTakeoutCouponError(null);
        toast.success(res.message);
      } else {
        setAppliedTakeoutCoupon(null);
        setTakeoutCouponError(res.message);
      }
    } catch (err) {
      setAppliedTakeoutCoupon(null);
      setTakeoutCouponError(
        err instanceof Error ? err.message : "No se pudo validar el cupón.",
      );
    } finally {
      setIsValidatingTakeoutCoupon(false);
    }
  };

  const handleUpdateTakeoutQty = (cartKey: string, delta: number) => {
    setTakeoutCart((prev) =>
      prev.flatMap((it) => {
        if (it.cartKey !== cartKey) return [it];
        const nextQty = it.quantity + delta;
        if (nextQty <= 0) return [];
        return [{ ...it, quantity: nextQty }];
      }),
    );
  };

  const handleSubmitTakeoutOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (takeoutCart.length === 0) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      toast.error(
        lang === "en"
          ? "Please enter your name and phone number."
          : "Ingresa tu nombre y teléfono para tu pedido.",
      );
      return;
    }
    if (orderType === "DELIVERY" && !deliveryAddress.trim()) {
      toast.error(
        lang === "en"
          ? "Please enter your delivery address."
          : "Ingresa tu dirección de entrega.",
      );
      return;
    }

    setIsSubmittingTakeout(true);
    try {
      const payload: CreateTakeoutOrderRequest = {
        orderType,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryAddress: orderType === "DELIVERY" ? deliveryAddress.trim() : null,
        notes: pickupNotes.trim() || null,
        items: takeoutCart.map((it) => ({
          productId: it.dish.id,
          quantity: it.quantity,
          notes: it.notes || undefined,
          modifierOptionIds: it.modifierOptionIds.length > 0 ? it.modifierOptionIds : undefined,
        })),
        ...(appliedTakeoutCoupon?.valid ? { couponCode: appliedTakeoutCoupon.code } : {}),
      };
      const created = await api.post<OrderResponse>(
        endpoints.publicMenu.createTakeoutOrder(slug),
        payload,
      );
      setActiveTakeout(created);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(`${TAKEOUT_FOLIO_STORAGE_PREFIX}${slug}`, created.folio);
      }
      setTakeoutCart([]);
      setAppliedTakeoutCoupon(null);
      setTakeoutCouponInput("");
      setTakeoutCouponError(null);
      setIsCheckoutOpen(false);
      toast.success(
        lang === "en"
          ? `Order #${created.folio} sent to kitchen!`
          : `¡Pedido #${created.folio} enviado a cocina!`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "No se pudo enviar tu pedido.";
      toast.error(msg);
    } finally {
      setIsSubmittingTakeout(false);
    }
  };

  const dismissTakeoutTracker = () => {
    setActiveTakeout(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(`${TAKEOUT_FOLIO_STORAGE_PREFIX}${slug}`);
    }
  };

  const handleSubmitReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim() || !resPhone.trim()) {
      toast.error(
        lang === "en"
          ? "Please enter your name and WhatsApp/phone number."
          : "Ingresa tu nombre y teléfono/WhatsApp.",
      );
      return;
    }
    setIsSubmittingRes(true);
    try {
      const payload: CreateReservationRequest = {
        entryType: reservationType,
        customerName: resName.trim(),
        customerPhone: resPhone.trim(),
        partySize: Math.max(1, Number(resPartySize) || 2),
        reservedDate: reservationType === "RESERVATION" ? resDate : null,
        reservedTime: reservationType === "RESERVATION" ? resTime : null,
        notes: resNotes.trim() || null,
      };
      const created = await api.post<ReservationResponse>(
        endpoints.publicMenu.createReservation(slug),
        payload,
      );
      setConfirmedReservation(created);
      toast.success(
        reservationType === "WAITLIST"
          ? lang === "en"
            ? `Joined waitlist (${created.code})!`
            : `¡Te anotamos en la lista de espera (${created.code})!`
          : lang === "en"
            ? `Reservation requested (${created.code})!`
            : `¡Reservación registrada (${created.code})!`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar la reservación.");
    } finally {
      setIsSubmittingRes(false);
    }
  };

  const categories = useMemo(() => {
    if (!catalog) return [];
    const countByCat = new Map<string, number>();
    dishes.forEach((d) => countByCat.set(d.categoryId, (countByCat.get(d.categoryId) ?? 0) + 1));
    return (catalog.categories || [])
      .filter((c) => (countByCat.get(c.id) ?? 0) > 0)
      .map((c) => ({ ...c, count: countByCat.get(c.id) ?? 0 }));
  }, [catalog, dishes]);

  const showcaseDishes = useMemo(() => {
    return dishes
      .filter(
        (d) => d.featured || d.isNew || getDiscountPercent(d.price, d.originalPrice) !== null,
      )
      .slice(0, 6);
  }, [dishes]);

  // Galería fotográfica de platillos: prioriza fotos reales subidas por el restaurante
  const galleryDishes = useMemo(() => {
    const withCustomPhoto = dishes.filter((d) => Boolean(d.imageUrl?.trim()));
    const withoutCustomPhoto = dishes.filter((d) => !d.imageUrl?.trim());
    const ordered = [
      ...withCustomPhoto,
      ...withoutCustomPhoto.filter((d) => d.featured),
      ...withoutCustomPhoto.filter((d) => !d.featured),
    ];
    return ordered.slice(0, 8);
  }, [dishes]);

  const openStatus = useMemo(
    () => evaluateOpenStatus(identity.openingHours, catalog?.timezone, now ?? clockTick),
    [identity.openingHours, catalog?.timezone, now, clockTick],
  );

  // Navegación con teclado dentro del Lightbox de la galería
  useEffect(() => {
    if (lightboxIndex === null || galleryDishes.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowRight") {
        setLightboxIndex((prev) => (prev === null ? null : (prev + 1) % galleryDishes.length));
      }
      if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + galleryDishes.length) % galleryDishes.length,
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, galleryDishes.length]);

  const hasOfferDishes = useMemo(
    () => dishes.some((d) => getDiscountPercent(d.price, d.originalPrice) !== null),
    [dishes],
  );
  const hasGlutenFreeDishes = useMemo(() => dishes.some((d) => d.glutenFree), [dishes]);

  const filteredDishes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dishes.filter((d) => {
      if (selectedCategory !== "ALL" && d.categoryId !== selectedCategory) return false;
      if (dietaryFilter === "FEATURED" && !d.featured) return false;
      if (dietaryFilter === "OFFERS" && getDiscountPercent(d.price, d.originalPrice) === null) return false;
      if (dietaryFilter === "VEGETARIAN" && !d.vegetarian) return false;
      if (dietaryFilter === "SPICY" && !d.spicy) return false;
      if (dietaryFilter === "GLUTEN_FREE" && !d.glutenFree) return false;
      if (
        q &&
        !d.name.toLowerCase().includes(q) &&
        !(d.nameEn ?? "").toLowerCase().includes(q) &&
        !d.description.toLowerCase().includes(q) &&
        !(d.descriptionEn ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [dishes, selectedCategory, dietaryFilter, searchQuery]);

  const activeTables = useMemo(() => catalog?.activeTables ?? [], [catalog]);

  const mapsHref = useMemo(() => {
    if (identity.googleMapsUrl?.trim()) return identity.googleMapsUrl.trim();
    if (identity.address?.trim()) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(identity.address.trim())}`;
    }
    return null;
  }, [identity.googleMapsUrl, identity.address]);

  const whatsappHref = useMemo(() => {
    if (!identity.whatsappNumber?.trim()) return null;
    const digits = identity.whatsappNumber.replace(/[^0-9]/g, "");
    if (!digits) return null;
    const text = encodeURIComponent(`Hola ${displayName}, vi su menú digital y me gustaría hacer una consulta.`);
    return `https://wa.me/${digits}?text=${text}`;
  }, [identity.whatsappNumber, displayName]);

  const instagramHref = useMemo(() => {
    if (!identity.instagramHandle?.trim()) return null;
    const handle = identity.instagramHandle.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/\/.*$/, "");
    return handle ? `https://instagram.com/${handle}` : null;
  }, [identity.instagramHandle]);

  const handleShare = async () => {
    const shareUrl = typeof window !== "undefined" ? window.location.href : `/m/${slug}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: displayName,
          text: identity.slogan || `Descubre la carta digital de ${displayName}`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback a copiar enlace
      }
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
      toast.success("Enlace copiado para compartir.");
    } catch {
      toast.info(shareUrl);
    }
  };

  const handleManualTableSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(manualTable.trim(), 10);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error("Ingresa un número de mesa válido.");
      return;
    }
    router.push(`/m/${slug}/${num}`);
  };

  const mood = identity.surfaceMood || "neutral";
  const moodClasses = useMemo(() => {
    if (mood === "warm_paper") {
      return {
        root: isLight ? "bg-[#faf6ee] text-[#2c241d]" : "bg-[#141210] text-[#f4eee6]",
        card: isLight
          ? "bg-[#fffdf9] border-[#e8dfcf] shadow-sm hover:border-brand/60"
          : "bg-[#1c1815] border-[#2e2620] shadow-md hover:border-brand/50",
        subcard: isLight ? "bg-[#faf6ee] border-[#e8dfcf]" : "bg-[#141210] border-[#2e2620]",
        muted: isLight ? "text-[#6e6257]" : "text-[#a89c91]",
      };
    }
    if (mood === "obsidian") {
      return {
        root: isLight ? "bg-white text-neutral-950" : "bg-[#060607] text-neutral-100",
        card: isLight
          ? "bg-white border-neutral-200 shadow-sm hover:border-brand/60"
          : "bg-[#0f0f12] border-neutral-800/80 shadow-md hover:border-brand/50",
        subcard: isLight ? "bg-neutral-50 border-neutral-200" : "bg-[#09090b] border-neutral-800",
        muted: isLight ? "text-neutral-500" : "text-neutral-400",
      };
    }
    return {
      root: isLight ? "bg-[#faf7f2] text-stone-900" : "bg-neutral-950 text-neutral-100",
      card: isLight
        ? "bg-white border-stone-200/90 shadow-sm hover:border-brand/60"
        : "bg-neutral-900/80 border-neutral-800/80 shadow-md hover:border-brand/50",
      subcard: isLight ? "bg-stone-50 border-stone-200" : "bg-neutral-950/70 border-neutral-800",
      muted: isLight ? "text-stone-500" : "text-neutral-400",
    };
  }, [mood, isLight]);

  const hasInfoCard = Boolean(
    identity.openingHours || identity.address || identity.phoneNumber || identity.wifiSsid,
  );
  const hasStoryOrInfo = Boolean(identity.storyText || hasInfoCard);

  if (notFound) {
    return (
      <main
        data-tenant-theme={isLight ? "light" : "dark"}
        style={themeStyle}
        className={cn("min-h-screen flex items-center justify-center p-6", moodClasses.root)}
      >
        <div
          style={{ borderRadius: "var(--card-radius)" }}
          className={cn("max-w-md w-full p-8 border text-center space-y-4", moodClasses.card)}
        >
          <UtensilsCrossedIcon className="w-10 h-10 mx-auto text-brand" />
          <h1 className="text-2xl font-black" style={{ fontFamily: "var(--font-display-family)" }}>
            Restaurante no encontrado
          </h1>
          <p className={cn("text-sm", moodClasses.muted)}>
            No encontramos un micro-sitio publicado para <strong>/{slug}</strong>. Verifica el enlace o el código QR.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div
      data-tenant-theme={isLight ? "light" : "dark"}
      data-surface-mood={mood}
      data-corner-radius={identity.cornerRadius || "organic"}
      style={themeStyle}
      className={cn(
        "min-h-screen flex flex-col transition-colors duration-200 selection:bg-brand selection:text-brand-foreground",
        !isLight && "dark",
        moodClasses.root,
      )}
    >
      {/* AMBIENTE ESTACIONAL EN 1 CLIC (SIN ALTERAR LA MARCA GUARDADA) */}
      <SeasonalBanner seasonalTheme={identity.seasonalTheme} />

      {/* CINTA PROMOCIONAL STICKY */}
      {identity.promoBannerText && !isPromoDismissed && (
        <div
          role="region"
          aria-label="Promoción especial"
          className="sticky top-0 z-40 px-4 py-2 text-xs flex items-center justify-center gap-3 font-bold bg-brand text-brand-foreground shadow-sm"
        >
          <div className="flex items-center gap-2 min-w-0 max-w-4xl">
            <FlameIcon className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            <span className="truncate">{identity.promoBannerText}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsPromoDismissed(true)}
            aria-label="Cerrar anuncio"
            className="p-0.5 rounded opacity-80 hover:opacity-100 shrink-0"
          >
            <XIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* HERO PORTADA CINEMATOGRÁFICA */}
      <header className="relative w-full overflow-hidden">
        <div className="relative h-56 sm:h-72 md:h-80 w-full overflow-hidden bg-neutral-900">
          {identity.bannerUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={identity.bannerUrl}
                alt={`Portada de ${displayName}`}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/35" />
            </>
          ) : (
            <div
              className="w-full h-full relative"
              style={{
                background:
                  "radial-gradient(ellipse at 50% 0%, color-mix(in oklab, var(--brand) 38%, transparent), transparent 72%), linear-gradient(135deg, #121110 0%, #1d1916 100%)",
              }}
            >
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
            </div>
          )}

          {/* Barra superior flotante: Badge + Idioma + Acciones de tema y compartir */}
          <div className="absolute top-4 inset-x-0 px-4 sm:px-6 max-w-5xl mx-auto flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white tracking-wide">
              <SparklesIcon className="w-3 h-3 text-brand" />
              {lang === "en" ? "Official Site" : "Sitio Oficial"}
            </span>
            <div className="flex items-center gap-2">
              {hasBilingualContent && (
                <div
                  role="group"
                  aria-label="Idioma del menú"
                  className="h-9 p-0.5 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-white text-[11px] font-bold flex items-center"
                >
                  <LanguagesIcon className="w-3.5 h-3.5 ml-2 mr-1 opacity-75 hidden sm:block" />
                  <button
                    type="button"
                    onClick={() => setLang("es")}
                    aria-pressed={lang === "es"}
                    className={cn(
                      "px-2.5 h-7 rounded-full transition-colors",
                      lang === "es" ? "bg-brand text-brand-foreground" : "text-white/80 hover:text-white",
                    )}
                  >
                    ES
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang("en")}
                    aria-pressed={lang === "en"}
                    className={cn(
                      "px-2.5 h-7 rounded-full transition-colors",
                      lang === "en" ? "bg-brand text-brand-foreground" : "text-white/80 hover:text-white",
                    )}
                  >
                    EN
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={handleShare}
                aria-label="Compartir micro-sitio"
                className="h-9 px-3 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors active:scale-95"
              >
                <Share2Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === "en" ? "Share" : "Compartir"}</span>
              </button>
              <button
                type="button"
                onClick={() => setThemeMode((m) => (m === "dark" ? "light" : "dark"))}
                aria-label={isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro"}
                className="h-9 w-9 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-colors active:scale-95"
              >
                {isLight ? <MoonIcon className="w-4 h-4" /> : <SunIcon className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        {/* TARJETA DE IDENTIDAD SUPERPUESTA AL HERO */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-20 sm:-mt-24 relative z-10">
          <div
            style={{ borderRadius: "var(--card-radius)" }}
            className={cn("border p-5 sm:p-7 shadow-xl backdrop-blur-sm", moodClasses.card)}
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
              {/* Logo o Monograma */}
              {identity.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={identity.logoUrl}
                  alt={displayName}
                  style={{ borderRadius: "min(var(--card-radius), 1rem)" }}
                  className="size-16 sm:size-20 object-contain border bg-white p-1.5 shadow-md shrink-0"
                />
              ) : (
                <div
                  style={{
                    borderRadius: "min(var(--card-radius), 1rem)",
                    fontFamily: "var(--font-display-family)",
                  }}
                  className="size-16 sm:size-20 bg-brand text-brand-foreground flex items-center justify-center text-3xl sm:text-4xl font-black shadow-md shrink-0"
                  aria-hidden
                >
                  {monogramOf(displayName)}
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1
                    className="text-2xl sm:text-4xl font-black capitalize tracking-tight leading-tight"
                    style={{ fontFamily: "var(--font-display-family)" }}
                  >
                    {displayName}
                  </h1>
                  {openStatus.isOpen !== null && (
                    <span
                      role="status"
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold border shadow-xs",
                        openStatus.isOpen
                          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-400"
                          : "bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-400",
                      )}
                    >
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          openStatus.isOpen ? "bg-emerald-500 animate-pulse" : "bg-rose-500",
                        )}
                      />
                      <span>
                        {lang === "en"
                          ? openStatus.isOpen
                            ? copy.openNow
                            : copy.closedNow
                          : openStatus.badgeLabel}
                      </span>
                      {openStatus.detail && (
                        <span className="font-semibold opacity-80">· {openStatus.detail}</span>
                      )}
                    </span>
                  )}
                </div>
                {identity.slogan && (
                  <p className={cn("text-sm sm:text-base font-medium", moodClasses.muted)}>
                    {identity.slogan}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  {identity.openingHours && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold",
                        moodClasses.subcard,
                      )}
                    >
                      <ClockIcon className="w-3.5 h-3.5 text-brand" />
                      {identity.openingHours}
                    </span>
                  )}
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold",
                      moodClasses.subcard,
                    )}
                  >
                    <UtensilsCrossedIcon className="w-3.5 h-3.5 text-brand" />
                    {dishes.length}{" "}
                    {lang === "en"
                      ? dishes.length === 1
                        ? "dish on menu"
                        : "dishes on menu"
                      : `${dishes.length === 1 ? "platillo" : "platillos"} en carta`}
                  </span>
                  {canOrderTakeout && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-brand/15 border border-brand/30 text-brand font-semibold">
                      <ShoppingBagIcon className="w-3.5 h-3.5" />
                      {pickupEnabled && deliveryEnabled
                        ? lang === "en"
                          ? "Pick-up & Delivery"
                          : "Pick-up y Domicilio"
                        : deliveryEnabled
                          ? copy.deliveryLabel
                          : copy.pickupLabel}
                    </span>
                  )}
                  {activeTables.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-semibold">
                      <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {lang === "en" ? "QR Table Ordering" : "Auto-pedido QR activo"}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* BOTONERA DE ACCIONES PRINCIPALES */}
            <div className="mt-5 pt-4 border-t border-border/50 flex flex-wrap items-center gap-2.5">
              <Button
                asChild
                className="bg-brand hover:bg-brand/90 text-brand-foreground font-bold h-10 px-5 shadow-md shadow-brand/20"
                style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
              >
                <a href="#carta">
                  {canOrderTakeout
                    ? copy.orderNowPickup
                    : lang === "en"
                      ? "Explore menu"
                      : "Explorar carta"}
                  <ArrowRightIcon className="w-4 h-4 ml-1.5" />
                </a>
              </Button>

              <Button
                asChild
                variant="outline"
                className="h-10 px-4 font-bold border-brand/40 text-brand hover:bg-brand/10"
                style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
              >
                <a href="#mesas">
                  <QrCodeIcon className="w-4 h-4 mr-1.5" />
                  {lang === "en" ? "Order at table" : "Ordenar desde mi mesa"}
                </a>
              </Button>

              {catalog?.reservationsEnabled && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setConfirmedReservation(null);
                    setIsReservationOpen(true);
                  }}
                  className="h-10 px-4 font-bold border-violet-500/40 text-violet-700 dark:text-violet-300 hover:bg-violet-500/10"
                  style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
                >
                  <CalendarClockIcon className="w-4 h-4 mr-1.5" />
                  {lang === "en" ? "Reserve / Waitlist" : "Reservar mesa"}
                </Button>
              )}

              {catalog?.loyaltyEnabled !== false && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsLoyaltyOpen(true)}
                  className="h-10 px-4 font-bold border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
                  style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
                >
                  <GiftIcon className="w-4 h-4 mr-1.5" />
                  {lang === "en" ? "Stamp Card" : "Tarjeta de sellos"}
                </Button>
              )}

              {whatsappHref && (
                <Button
                  asChild
                  variant="outline"
                  className="h-10 px-4 font-semibold border-emerald-500/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10"
                  style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
                >
                  <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
                    💬 WhatsApp
                  </a>
                </Button>
              )}

              {mapsHref && (
                <Button
                  asChild
                  variant="outline"
                  className="h-10 px-4 font-semibold"
                  style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
                >
                  <a href={mapsHref} target="_blank" rel="noopener noreferrer">
                    <MapPinIcon className="w-4 h-4 mr-1.5 text-brand" />
                    {lang === "en" ? "Directions" : "Cómo llegar"}
                  </a>
                </Button>
              )}

              {identity.phoneNumber && (
                <Button
                  asChild
                  variant="outline"
                  className="h-10 px-4 font-semibold"
                  style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
                >
                  <a href={`tel:${identity.phoneNumber.replace(/[^0-9+]/g, "")}`}>
                    <PhoneIcon className="w-4 h-4 mr-1.5 text-brand" />
                    {lang === "en" ? "Call" : "Llamar"}
                  </a>
                </Button>
              )}

              {instagramHref && (
                <Button
                  asChild
                  variant="outline"
                  className="h-10 px-4 font-semibold"
                  style={{ borderRadius: "min(var(--card-radius), 0.75rem)" }}
                >
                  <a href={instagramHref} target="_blank" rel="noopener noreferrer">
                    📸 @{identity.instagramHandle?.replace(/^@/, "")}
                  </a>
                </Button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-10 flex-1">
        {/* SEGUIMIENTO EN VIVO DE PEDIDO PARA LLEVAR / DOMICILIO */}
        {activeTakeout && (() => {
          const isPaid = activeTakeout.status === "PAID";
          const isReady = activeTakeout.status === "READY" || isPaid;
          const isCooking =
            isReady ||
            activeTakeout.status === "SENT" ||
            activeTakeout.items.some(
              (i) => i.kitchenStatus === "IN_PREPARATION" || i.kitchenStatus === "READY",
            );
          const isDeliveryOrder = activeTakeout.orderType === "DELIVERY";
          return (
            <section
              aria-label={copy.trackOrder}
              style={{ borderRadius: "var(--card-radius)" }}
              className={cn(
                "border-2 border-brand/50 p-5 sm:p-6 space-y-4 shadow-lg",
                moodClasses.card,
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand text-brand-foreground text-[11px] font-black uppercase tracking-wider">
                      {isDeliveryOrder ? (
                        <>
                          <BikeIcon className="w-3.5 h-3.5" /> {copy.deliveryLabel}
                        </>
                      ) : (
                        <>
                          <ShoppingBagIcon className="w-3.5 h-3.5" /> {copy.pickupLabel}
                        </>
                      )}
                    </span>
                    <span className="font-mono text-xs font-bold opacity-80">
                      #{activeTakeout.folio}
                    </span>
                    {isPaid && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold">
                        <CheckCircle2Icon className="w-3.5 h-3.5" />
                        {lang === "en" ? "Paid online" : "Pagado en línea"}
                      </span>
                    )}
                  </div>
                  <h2
                    className="text-lg sm:text-xl font-black"
                    style={{ fontFamily: "var(--font-display-family)" }}
                  >
                    {isReady
                      ? isDeliveryOrder
                        ? lang === "en"
                          ? "Your order is ready for delivery!"
                          : "¡Tu pedido está listo para envío!"
                        : lang === "en"
                          ? "Your order is ready for pick-up!"
                          : "¡Tu pedido está listo para recoger!"
                      : lang === "en"
                        ? "We are preparing your order"
                        : "Estamos preparando tu pedido"}
                  </h2>
                  {activeTakeout.customerName && (
                    <p className={cn("text-xs", moodClasses.muted)}>
                      {activeTakeout.customerName}
                      {activeTakeout.deliveryAddress ? ` · ${activeTakeout.deliveryAddress}` : ""}
                    </p>
                  )}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={dismissTakeoutTracker}
                  className="text-xs opacity-70 hover:opacity-100"
                >
                  <XIcon className="w-3.5 h-3.5 mr-1" />
                  {lang === "en" ? "Hide" : "Ocultar"}
                </Button>
              </div>

              {/* Barra de 3 pasos en vivo */}
              <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                {[
                  {
                    done: true,
                    label: lang === "en" ? "1. Received" : "1. Recibido",
                  },
                  {
                    done: isCooking,
                    label: lang === "en" ? "2. In kitchen" : "2. En cocina",
                  },
                  {
                    done: isReady,
                    label: lang === "en" ? "3. Ready!" : "3. ¡Listo!",
                  },
                ].map((step) => (
                  <div
                    key={step.label}
                    className={cn(
                      "rounded-xl py-2 px-2 border transition-colors",
                      step.done
                        ? "bg-brand/15 border-brand/50 text-brand"
                        : cn("opacity-50", moodClasses.subcard),
                    )}
                  >
                    {step.label}
                  </div>
                ))}
              </div>

              {/* Detalle de platillos del pedido */}
              <div className={cn("rounded-xl border p-3 space-y-1.5 text-xs", moodClasses.subcard)}>
                {activeTakeout.items.map((it) => (
                  <div key={it.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold">
                        {it.quantity}× {it.productName}
                      </span>
                      {it.modifiers && it.modifiers.length > 0 && (
                        <p className={cn("text-[11px]", moodClasses.muted)}>
                          {it.modifiers.map((m) => m.optionName).join(" · ")}
                        </p>
                      )}
                    </div>
                    <span className="font-mono font-semibold shrink-0">
                      {formatPrice(it.unitPrice * it.quantity)}
                    </span>
                  </div>
                ))}
                <div className="pt-2 mt-1 border-t border-border/50 flex items-center justify-between text-sm font-black">
                  <span>Total</span>
                  <span className="text-brand">{formatPrice(activeTakeout.total)}</span>
                </div>
              </div>

              {!isPaid && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className={cn("text-xs", moodClasses.muted)}>
                    {lang === "en"
                      ? "Pay ahead online or pay when picking up your order."
                      : "Puedes pagar en línea ahora o al recibir tu pedido."}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsTakeoutMpOpen(true)}
                    className="bg-[#009EE3] hover:bg-[#0089c7] text-white font-bold"
                  >
                    <CreditCardIcon className="w-4 h-4 mr-1.5" />
                    {copy.payWithMp}
                  </Button>
                </div>
              )}
            </section>
          );
        })()}
        {/* NUESTRA HISTORIA & VISÍTANOS */}
        {hasStoryOrInfo && (
          <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {identity.storyText && (
              <div
                style={{ borderRadius: "var(--card-radius)" }}
                className={cn(
                  "border p-5 sm:p-6 space-y-2.5",
                  hasInfoCard ? "md:col-span-7" : "md:col-span-12",
                  moodClasses.card,
                )}
              >
                <span className="text-[11px] font-black uppercase tracking-widest text-brand">
                  Nuestra Historia
                </span>
                <h2
                  className="text-xl sm:text-2xl font-black tracking-tight"
                  style={{ fontFamily: "var(--font-display-family)" }}
                >
                  La esencia de {displayName}
                </h2>
                <p className={cn("text-sm leading-relaxed whitespace-pre-line", moodClasses.muted)}>
                  {identity.storyText}
                </p>
              </div>
            )}

            {hasInfoCard && (
              <div
                style={{ borderRadius: "var(--card-radius)" }}
                className={cn(
                  "border p-5 sm:p-6 space-y-3.5",
                  identity.storyText ? "md:col-span-5" : "md:col-span-12",
                  moodClasses.card,
                )}
              >
                <span className="text-[11px] font-black uppercase tracking-widest text-brand">
                  Visítanos
                </span>
                <div className="space-y-3 text-sm">
                  {identity.openingHours && (
                    <div className="flex items-start gap-2.5">
                      <ClockIcon className="w-4 h-4 text-brand mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-bold uppercase tracking-wide opacity-70">Horario</p>
                          {openStatus.isOpen !== null && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border",
                                openStatus.isOpen
                                  ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                                  : "bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-400",
                              )}
                            >
                              <span
                                className={cn(
                                  "size-1.5 rounded-full",
                                  openStatus.isOpen ? "bg-emerald-500" : "bg-rose-500",
                                )}
                              />
                              {openStatus.badgeLabel}
                            </span>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          {(openStatus.segments.length > 0 ? openStatus.segments : [identity.openingHours]).map(
                            (seg, i) => (
                              <p key={i} className="font-medium leading-snug">
                                {seg}
                              </p>
                            ),
                          )}
                        </div>
                        {openStatus.detail && (
                          <p className={cn("text-xs", moodClasses.muted)}>{openStatus.detail}</p>
                        )}
                      </div>
                    </div>
                  )}

                  {identity.address && (
                    <div className="flex items-start gap-2.5">
                      <MapPinIcon className="w-4 h-4 text-brand mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wide opacity-70">Dirección</p>
                        <p className="font-medium">{identity.address}</p>
                        {mapsHref && (
                          <a
                            href={mapsHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline mt-0.5"
                          >
                            Abrir en Google Maps
                            <ExternalLinkIcon className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {identity.phoneNumber && (
                    <div className="flex items-start gap-2.5">
                      <PhoneIcon className="w-4 h-4 text-brand mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide opacity-70">Teléfono</p>
                        <a
                          href={`tel:${identity.phoneNumber.replace(/[^0-9+]/g, "")}`}
                          className="font-semibold hover:text-brand transition-colors"
                        >
                          {identity.phoneNumber}
                        </a>
                      </div>
                    </div>
                  )}

                  {identity.wifiSsid && (
                    <div className="flex items-start gap-2.5 pt-2 border-t border-border/50">
                      <WifiIcon className="w-4 h-4 text-brand mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold uppercase tracking-wide opacity-70">Wi-Fi Clientes</p>
                        <p className="font-medium text-xs mt-0.5">
                          Red: <strong>{identity.wifiSsid}</strong>
                          {identity.wifiPassword && (
                            <>
                              {" · "}Clave: <strong>{identity.wifiPassword}</strong>
                            </>
                          )}
                        </p>
                      </div>
                      {identity.wifiPassword && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(identity.wifiPassword ?? "");
                            toast.success("Clave Wi-Fi copiada.");
                          }}
                          className="text-[11px] font-bold text-brand hover:underline flex items-center gap-1 shrink-0"
                        >
                          <CopyIcon className="w-3 h-3" />
                          Copiar
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* DESTACADOS Y OFERTAS DEL DÍA */}
        {showcaseDishes.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <span className="text-[11px] font-black uppercase tracking-widest text-brand flex items-center gap-1">
                  <StarIcon className="w-3.5 h-3.5 fill-current" /> Selección de la Casa
                </span>
                <h2
                  className="text-xl sm:text-2xl font-black tracking-tight mt-0.5"
                  style={{ fontFamily: "var(--font-display-family)" }}
                >
                  Recomendaciones & Ofertas
                </h2>
              </div>
              <a href="#carta" className="text-xs font-bold text-brand hover:underline">
                Ver carta completa →
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {showcaseDishes.map((dish) => {
                const visual = getFoodVisual(dish.name, dish.categoryName);
                const discountPct = getDiscountPercent(dish.price, dish.originalPrice);
                const dishTitle = localizedText(lang, dish.name, dish.nameEn);
                const dishDesc = localizedText(lang, dish.description, dish.descriptionEn);
                const catTitle = localizedText(lang, dish.categoryName, dish.categoryNameEn);
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => openDishQuickView(dish)}
                    style={{ borderRadius: "var(--card-radius)" }}
                    className={cn(
                      "group text-left overflow-hidden border transition-all flex flex-col cursor-pointer",
                      moodClasses.card,
                    )}
                  >
                    <div className="relative h-40 w-full overflow-hidden bg-neutral-900">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveDishImage(dish.imageUrl, visual.image)}
                        onError={handleImgFallback(visual.image)}
                        alt={dishTitle}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        loading="lazy"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                      <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 flex-wrap">
                          {dish.featured && (
                            <Badge className="bg-brand text-brand-foreground border-none text-[10px] font-black px-2 py-0.5 shadow">
                              ⭐ Chef
                            </Badge>
                          )}
                          {dish.isNew && (
                            <Badge className="bg-violet-600 text-white border-none text-[10px] font-black px-2 py-0.5 shadow">
                              ✨ {lang === "en" ? "New" : "Nuevo"}
                            </Badge>
                          )}
                        </div>
                        {discountPct !== null && (
                          <span className="rounded-full bg-rose-600 text-white font-black text-[10px] px-2 py-0.5 shadow">
                            −{discountPct}%
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-2 w-full">
                      <div>
                        <p className={cn("text-[10px] font-bold uppercase tracking-wider", moodClasses.muted)}>
                          {catTitle}
                        </p>
                        <h3
                          className="text-base font-extrabold leading-snug mt-0.5 group-hover:text-brand transition-colors"
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          {dishTitle}
                        </h3>
                        {dishDesc && (
                          <p className={cn("text-xs mt-1 line-clamp-2", moodClasses.muted)}>
                            {dishDesc}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-border/40">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-base font-black text-brand">
                            {formatPrice(dish.price)}
                          </span>
                          {discountPct !== null && dish.originalPrice != null && (
                            <span className="text-xs line-through opacity-50 tabular-nums">
                              {formatPrice(dish.originalPrice)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-xs">
                          {dish.spicy && <span title="Picante">🌶️</span>}
                          {dish.vegetarian && <span title="Vegetariano">🌱</span>}
                          {dish.glutenFree && <span title="Sin gluten">🌾</span>}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* GALERÍA VISUAL DE PLATILLOS */}
        {galleryDishes.length >= 2 && (
          <section id="galeria" className="scroll-mt-16 space-y-4">
            <div className="flex items-end justify-between gap-2">
              <div>
                <span className="text-[11px] font-black uppercase tracking-widest text-brand flex items-center gap-1.5">
                  <CameraIcon className="w-3.5 h-3.5" /> Galería de Platillos
                </span>
                <h2
                  className="text-xl sm:text-2xl font-black tracking-tight mt-0.5"
                  style={{ fontFamily: "var(--font-display-family)" }}
                >
                  Así se ve nuestra cocina
                </h2>
              </div>
              <span className={cn("text-xs font-medium", moodClasses.muted)}>
                Toca una foto para ampliar
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 auto-rows-[135px] sm:auto-rows-[155px]">
              {galleryDishes.map((dish, idx) => {
                const visual = getFoodVisual(dish.name, dish.categoryName);
                const isLead = idx === 0 && galleryDishes.length >= 3;
                const discountPct = getDiscountPercent(dish.price, dish.originalPrice);
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    aria-label={`Ampliar foto de ${dish.name}`}
                    style={{ borderRadius: "min(var(--card-radius), 1rem)" }}
                    className={cn(
                      "group relative overflow-hidden border border-border/50 bg-neutral-900 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                      isLead && "col-span-2 row-span-2",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={resolveDishImage(dish.imageUrl, visual.image)}
                      onError={handleImgFallback(visual.image)}
                      alt={dish.name}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-85 group-hover:opacity-100 transition-opacity" />
                    {discountPct !== null && (
                      <span className="absolute top-2 right-2 rounded-full bg-rose-600 text-white font-black text-[10px] px-2 py-0.5 shadow">
                        −{discountPct}%
                      </span>
                    )}
                    <div className="absolute bottom-2.5 inset-x-2.5 text-white">
                      <p className={cn("font-extrabold leading-tight line-clamp-1", isLead ? "text-base sm:text-lg" : "text-xs")}>
                        {dish.name}
                      </p>
                      <p className="text-[11px] font-bold text-white/85">
                        {formatPrice(dish.price)} {currencyConfig.code}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* CARTA PÚBLICA EXPLORATORIA */}
        <section id="carta" className="scroll-mt-16 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-black uppercase tracking-widest text-brand">
                {lang === "en" ? "Digital Menu" : "Carta Digital"}
              </span>
              <h2
                className="text-2xl sm:text-3xl font-black tracking-tight mt-0.5"
                style={{ fontFamily: "var(--font-display-family)" }}
              >
                {lang === "en" ? "Explore our menu" : "Explora nuestro menú"}
              </h2>
            </div>

            <div className="relative w-full sm:w-72">
              <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === "en" ? copy.searchPlaceholder : "Buscar platillo o ingrediente..."
                }
                className="pl-10 pr-8 h-10 rounded-full text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-3 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100"
                >
                  <XIcon className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Chips de categoría */}
          {categories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory("ALL")}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border",
                  selectedCategory === "ALL"
                    ? "bg-brand text-brand-foreground border-brand shadow-sm"
                    : cn("hover:border-brand/50", moodClasses.card),
                )}
              >
                🍽️ {copy.allCategories} ({dishes.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border",
                    selectedCategory === cat.id
                      ? "bg-brand text-brand-foreground border-brand shadow-sm"
                      : cn("hover:border-brand/50", moodClasses.card),
                  )}
                >
                  {getCategoryEmoji(cat.name)} {localizedText(lang, cat.name, cat.nameEn)} ({cat.count})
                </button>
              ))}
            </div>
          )}

          {/* Filtros gastronómicos rápidos */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: "ALL", label: copy.all, icon: "✨" },
              { id: "FEATURED", label: lang === "en" ? "Chef's Picks" : "Del Chef", icon: "⭐" },
              ...(hasOfferDishes ? [{ id: "OFFERS", label: copy.offers, icon: "🏷️" }] : []),
              { id: "VEGETARIAN", label: copy.vegetarian, icon: "🌱" },
              { id: "SPICY", label: copy.spicy, icon: "🌶️" },
              ...(hasGlutenFreeDishes
                ? [{ id: "GLUTEN_FREE", label: copy.glutenFree, icon: "🌾" }]
                : []),
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDietaryFilter(f.id as typeof dietaryFilter)}
                className={cn(
                  "px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap transition-all border",
                  dietaryFilter === f.id
                    ? "bg-brand/15 text-brand border-brand/50"
                    : cn("opacity-75 hover:opacity-100", moodClasses.card),
                )}
              >
                {f.icon} {f.label}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  style={{ borderRadius: "var(--card-radius)" }}
                  className={cn("h-28 border animate-pulse", moodClasses.card)}
                />
              ))}
            </div>
          ) : filteredDishes.length === 0 ? (
            <div
              style={{ borderRadius: "var(--card-radius)" }}
              className={cn("border py-14 text-center space-y-1.5", moodClasses.card)}
            >
              <UtensilsCrossedIcon className="w-8 h-8 mx-auto opacity-40" />
              <p className="text-sm font-bold">
                {lang === "en"
                  ? "No dishes match this filter"
                  : "No encontramos platillos con ese filtro"}
              </p>
              <p className={cn("text-xs", moodClasses.muted)}>
                {lang === "en"
                  ? "Try clearing your search or picking another category."
                  : "Prueba limpiar la búsqueda o seleccionar otra categoría."}
              </p>
            </div>
          ) : identity.menuLayout === "bistro" ? (
            <div className="space-y-2">
              {filteredDishes.map((dish) => {
                const visual = getFoodVisual(dish.name, dish.categoryName);
                const discountPct = getDiscountPercent(dish.price, dish.originalPrice);
                const dishTitle = localizedText(lang, dish.name, dish.nameEn);
                const dishDesc = localizedText(lang, dish.description, dish.descriptionEn);
                const catTitle = localizedText(lang, dish.categoryName, dish.categoryNameEn);
                const hasMods = dish.modifierGroups.length > 0;
                return (
                  <div
                    key={dish.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openDishQuickView(dish)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openDishQuickView(dish);
                      }
                    }}
                    style={{ borderRadius: "var(--card-radius)" }}
                    className={cn(
                      "w-full text-left p-3 border transition-all flex items-center justify-between gap-3 cursor-pointer",
                      moodClasses.card,
                    )}
                  >
                    <div className="relative size-14 rounded-lg overflow-hidden shrink-0 bg-neutral-800">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveDishImage(dish.imageUrl, visual.image)}
                        onError={handleImgFallback(visual.image)}
                        alt={dishTitle}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      {discountPct !== null && (
                        <span className="absolute top-0.5 left-0.5 rounded bg-rose-600 text-white font-black text-[9px] px-1">
                          −{discountPct}%
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-bold truncate" style={{ fontFamily: "var(--font-display-family)" }}>
                          {dishTitle}
                        </h3>
                        {dish.featured && <span className="text-[10px] font-bold text-brand">⭐ Chef</span>}
                        {dish.isNew && (
                          <span className="text-[10px] font-bold text-violet-500">
                            ✨ {lang === "en" ? "New" : "Nuevo"}
                          </span>
                        )}
                        {dish.spicy && <span className="text-[10px]">🌶️</span>}
                        {dish.vegetarian && <span className="text-[10px]">🌱</span>}
                        {dish.glutenFree && <span className="text-[10px]">🌾</span>}
                      </div>
                      <p className={cn("text-xs truncate mt-0.5", moodClasses.muted)}>
                        {dishDesc || catTitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        {discountPct !== null && dish.originalPrice != null && (
                          <div className="text-[10px] line-through opacity-50 tabular-nums">
                            {formatPrice(dish.originalPrice)}
                          </div>
                        )}
                        <span className="text-sm font-black text-brand">{formatPrice(dish.price)}</span>
                      </div>
                      {canOrderTakeout && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (hasMods) {
                              openDishQuickView(dish);
                            } else {
                              addDishToTakeoutCart(dish, 1, [], [], "");
                            }
                          }}
                          className="h-8 px-2.5 rounded-full bg-brand text-brand-foreground text-[11px] font-bold hover:bg-brand/90 active:scale-95 transition-all"
                        >
                          {hasMods ? copy.customizeBtn : `+ ${copy.addBtn}`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className={cn(
                "grid gap-4",
                identity.menuLayout === "editorial"
                  ? "grid-cols-1 md:grid-cols-2"
                  : "grid-cols-1 md:grid-cols-2",
              )}
            >
              {filteredDishes.map((dish) => {
                const visual = getFoodVisual(dish.name, dish.categoryName);
                const discountPct = getDiscountPercent(dish.price, dish.originalPrice);
                const dishTitle = localizedText(lang, dish.name, dish.nameEn);
                const dishDesc = localizedText(lang, dish.description, dish.descriptionEn);
                const hasMods = dish.modifierGroups.length > 0;
                return (
                  <div
                    key={dish.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openDishQuickView(dish)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openDishQuickView(dish);
                      }
                    }}
                    style={{ borderRadius: "var(--card-radius)" }}
                    className={cn(
                      "group text-left border transition-all cursor-pointer overflow-hidden",
                      identity.menuLayout === "editorial"
                        ? "flex flex-col"
                        : "p-3.5 flex items-stretch gap-3.5",
                      moodClasses.card,
                    )}
                  >
                    {identity.menuLayout === "editorial" && (
                      <div className="relative h-44 w-full overflow-hidden bg-neutral-900">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveDishImage(dish.imageUrl, visual.image)}
                          onError={handleImgFallback(visual.image)}
                          alt={dishTitle}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          loading="lazy"
                        />
                        {discountPct !== null && (
                          <span className="absolute top-2.5 right-2.5 rounded-full bg-rose-600 text-white font-black text-[11px] px-2.5 py-0.5 shadow">
                            −{discountPct}%
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      className={cn(
                        "flex-1 min-w-0 flex flex-col justify-between gap-2",
                        identity.menuLayout === "editorial" && "p-4",
                      )}
                    >
                      <div>
                        <h3
                          className="text-base font-extrabold leading-snug group-hover:text-brand transition-colors"
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          {dishTitle}
                        </h3>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          {dish.featured && (
                            <Badge className="bg-brand/15 text-brand border-none text-[10px] font-bold px-1.5 py-0">
                              ⭐ Chef
                            </Badge>
                          )}
                          {dish.isNew && (
                            <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-300 border-none text-[10px] font-bold px-1.5 py-0">
                              ✨ {lang === "en" ? "New" : "Nuevo"}
                            </Badge>
                          )}
                          {dish.spicy && (
                            <Badge className="bg-red-500/15 text-red-600 dark:text-red-400 border-none text-[10px] font-bold px-1.5 py-0">
                              🌶️ {copy.spicy}
                            </Badge>
                          )}
                          {dish.vegetarian && (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-none text-[10px] font-bold px-1.5 py-0">
                              🌱 Veg
                            </Badge>
                          )}
                          {dish.glutenFree && (
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none text-[10px] font-bold px-1.5 py-0">
                              🌾 {copy.glutenFree}
                            </Badge>
                          )}
                        </div>
                        <p className={cn("text-xs mt-1.5 line-clamp-2 leading-relaxed", moodClasses.muted)}>
                          {dishDesc ||
                            (lang === "en"
                              ? "Freshly prepared with selected ingredients."
                              : "Preparado al momento con ingredientes seleccionados.")}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/40">
                        <div className="flex items-baseline gap-2">
                          <span className="text-base font-black text-brand">
                            {formatPrice(dish.price)}{" "}
                            <span className="text-[11px] font-normal opacity-70">{currencyConfig.code}</span>
                          </span>
                          {discountPct !== null && dish.originalPrice != null && (
                            <span className="text-xs line-through opacity-50 tabular-nums">
                              {formatPrice(dish.originalPrice)}
                            </span>
                          )}
                        </div>
                        {dish.soldOut ? (
                          <span className="h-7 px-2.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-bold inline-flex items-center shrink-0">
                            🚫 {lang === "en" ? "Sold out" : "Agotado"}
                          </span>
                        ) : canOrderTakeout ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (hasMods) {
                                openDishQuickView(dish);
                              } else {
                                addDishToTakeoutCart(dish, 1, [], [], "");
                              }
                            }}
                            aria-label={
                              hasMods
                                ? `${copy.customizeBtn} ${dishTitle}`
                                : `${copy.addBtn} ${dishTitle}`
                            }
                            className="h-7 px-2.5 rounded-full bg-brand text-brand-foreground text-[11px] font-bold hover:bg-brand/90 active:scale-95 transition-all shrink-0"
                          >
                            {hasMods ? copy.customizeBtn : `+ ${copy.addBtn}`}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {identity.menuLayout !== "editorial" && (
                      <div
                        style={{ borderRadius: "calc(var(--card-radius) * 0.7)" }}
                        className="relative size-24 sm:size-28 shrink-0 overflow-hidden bg-neutral-800 border border-border/40 self-center"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveDishImage(dish.imageUrl, visual.image)}
                          onError={handleImgFallback(visual.image)}
                          alt={dishTitle}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                        {discountPct !== null && (
                          <span className="absolute top-1.5 left-1.5 rounded-full bg-rose-600 text-white font-black text-[10px] px-1.5 py-0.5 shadow leading-none">
                            −{discountPct}%
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* SELECTOR DE MESA REAL ("¿YA ESTÁS EN EL RESTAURANTE?") */}
        <section
          id="mesas"
          style={{ borderRadius: "var(--card-radius)" }}
          className={cn("scroll-mt-16 border p-5 sm:p-7 space-y-5", moodClasses.card)}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-black uppercase tracking-widest text-brand flex items-center gap-1.5">
                <QrCodeIcon className="w-3.5 h-3.5" /> Auto-pedido en mesa
              </span>
              <h2
                className="text-xl sm:text-2xl font-black tracking-tight mt-0.5"
                style={{ fontFamily: "var(--font-display-family)" }}
              >
                ¿Ya estás en el restaurante?
              </h2>
              <p className={cn("text-xs sm:text-sm mt-0.5", moodClasses.muted)}>
                Elige tu número de mesa para ordenar directo a cocina, llamar al mesero o pedir tu cuenta.
              </p>
            </div>

            <form onSubmit={handleManualTableSubmit} className="flex items-center gap-2 shrink-0">
              <Input
                type="number"
                min={1}
                placeholder="# Mesa"
                value={manualTable}
                onChange={(e) => setManualTable(e.target.value)}
                aria-label="Número de mesa"
                className="w-24 h-9 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                className="h-9 bg-brand hover:bg-brand/90 text-brand-foreground font-bold text-xs"
              >
                Abrir menú
              </Button>
            </form>
          </div>

          {activeTables.length > 0 ? (
            <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
              {activeTables.map((tableNum) => (
                <Link
                  key={tableNum}
                  href={`/m/${slug}/${tableNum}`}
                  style={{ borderRadius: "min(var(--card-radius), 0.9rem)" }}
                  className={cn(
                    "group flex flex-col items-center justify-center p-3.5 border transition-all text-center active:scale-95 hover:border-brand hover:shadow-md",
                    moodClasses.subcard,
                  )}
                >
                  <span className={cn("text-[11px] font-semibold group-hover:text-brand", moodClasses.muted)}>
                    Mesa
                  </span>
                  <span className="text-2xl font-black group-hover:text-brand transition-colors">
                    {tableNum}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className={cn("text-xs italic", moodClasses.muted)}>
              Escanea el código QR de tu mesa o escribe tu número arriba para abrir tu comanda digital.
            </p>
          )}
        </section>
      </main>

      {/* FOOTER DE MARCA */}
      <footer className="border-t border-border/50 mt-8 py-8 px-4 text-center space-y-3">
        <div className="max-w-5xl mx-auto flex flex-col items-center gap-2">
          <p className="text-sm font-extrabold" style={{ fontFamily: "var(--font-display-family)" }}>
            {displayName}
          </p>
          {identity.slogan && <p className={cn("text-xs italic", moodClasses.muted)}>&ldquo;{identity.slogan}&rdquo;</p>}
          <p className={cn("text-[11px] pt-1", moodClasses.muted)}>
            Micro-sitio y menú digital impulsado por <strong>RestoHub</strong>
          </p>
        </div>
      </footer>

      {/* LIGHTBOX DE GALERÍA DE PLATILLOS */}
      {lightboxIndex !== null && galleryDishes[lightboxIndex] && (() => {
        const dish = galleryDishes[lightboxIndex];
        const visual = getFoodVisual(dish.name, dish.categoryName);
        const discountPct = getDiscountPercent(dish.price, dish.originalPrice);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Galería: ${dish.name}`}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4"
            onClick={() => setLightboxIndex(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-2xl w-full flex flex-col gap-3"
            >
              <div className="flex items-center justify-between text-white text-xs">
                <span className="font-bold opacity-80">
                  {lightboxIndex + 1} / {galleryDishes.length} · {dish.categoryName}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Cerrar galería"
                  className="size-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
                >
                  <XIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="relative rounded-2xl overflow-hidden bg-neutral-950 border border-white/10 shadow-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveDishImage(dish.imageUrl, visual.image)}
                  onError={handleImgFallback(visual.image)}
                  alt={dish.name}
                  className="w-full max-h-[65vh] object-cover"
                />

                {galleryDishes.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxIndex((lightboxIndex - 1 + galleryDishes.length) % galleryDishes.length)
                      }
                      aria-label="Foto anterior"
                      className="absolute left-3 top-1/2 -translate-y-1/2 size-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center border border-white/15"
                    >
                      <ChevronLeftIcon className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightboxIndex((lightboxIndex + 1) % galleryDishes.length)}
                      aria-label="Foto siguiente"
                      className="absolute right-3 top-1/2 -translate-y-1/2 size-10 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center border border-white/15"
                    >
                      <ChevronRightIcon className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-white px-1">
                <div className="min-w-0">
                  <h3 className="text-lg font-black" style={{ fontFamily: "var(--font-display-family)" }}>
                    {dish.name}
                  </h3>
                  {dish.description && (
                    <p className="text-xs text-white/75 line-clamp-2 mt-0.5">{dish.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    {discountPct !== null && dish.originalPrice != null && (
                      <div className="text-xs line-through text-white/50 tabular-nums">
                        {formatPrice(dish.originalPrice)}
                      </div>
                    )}
                    <span className="text-lg font-black text-brand">{formatPrice(dish.price)} {currencyConfig.code}</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-brand hover:bg-brand/90 text-brand-foreground font-bold"
                    onClick={() => {
                      setLightboxIndex(null);
                      openDishQuickView(dish);
                    }}
                  >
                    {lang === "en" ? "View dish" : "Ver platillo"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL QUICK VIEW DEL PLATILLO + MODIFICADORES + PEDIDO PARA LLEVAR */}
      {selectedDish && (() => {
        const visual = getFoodVisual(selectedDish.name, selectedDish.categoryName);
        const discountPct = getDiscountPercent(selectedDish.price, selectedDish.originalPrice);
        const dishTitle = localizedText(lang, selectedDish.name, selectedDish.nameEn);
        const dishDesc = localizedText(lang, selectedDish.description, selectedDish.descriptionEn);
        const catTitle = localizedText(lang, selectedDish.categoryName, selectedDish.categoryNameEn);
        const quickUnitPrice = selectedDish.price + quickViewExtraPrice;
        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedDish(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ borderRadius: "var(--card-radius)" }}
              className={cn(
                "max-w-md w-full max-h-[90vh] flex flex-col border overflow-hidden shadow-2xl",
                moodClasses.card,
              )}
            >
              <div className="relative h-48 w-full bg-neutral-900 shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveDishImage(selectedDish.imageUrl, visual.image)}
                  onError={handleImgFallback(visual.image)}
                  alt={dishTitle}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />
                <button
                  type="button"
                  onClick={() => setSelectedDish(null)}
                  aria-label="Cerrar detalle"
                  className="absolute top-3 right-3 size-8 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                >
                  <XIcon className="w-4 h-4" />
                </button>
                {discountPct !== null && (
                  <span className="absolute top-3 left-3 rounded-full bg-rose-600 text-white font-black text-xs px-2.5 py-1 shadow">
                    −{discountPct}% OFF
                  </span>
                )}
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-brand">
                    {catTitle}
                  </p>
                  <h3 className="text-xl font-black leading-tight" style={{ fontFamily: "var(--font-display-family)" }}>
                    {dishTitle}
                  </h3>
                </div>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-black text-brand">
                    {formatPrice(quickUnitPrice)} {currencyConfig.code}
                  </span>
                  {discountPct !== null && selectedDish.originalPrice != null && (
                    <>
                      <span className="text-sm line-through opacity-50 tabular-nums">
                        {formatPrice(selectedDish.originalPrice)}
                      </span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                        {lang === "en"
                          ? `Save ${formatPrice(selectedDish.originalPrice - selectedDish.price)}`
                          : `Ahorras ${formatPrice(selectedDish.originalPrice - selectedDish.price)}`}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {selectedDish.featured && (
                    <Badge className="bg-brand/15 text-brand border-none text-xs">⭐ Recomendado del Chef</Badge>
                  )}
                  {selectedDish.isNew && (
                    <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-300 border-none text-xs">
                      ✨ {lang === "en" ? "New" : "Nuevo"}
                    </Badge>
                  )}
                  {selectedDish.spicy && (
                    <Badge className="bg-red-500/15 text-red-600 dark:text-red-400 border-none text-xs">
                      🌶️ {copy.spicy}
                    </Badge>
                  )}
                  {selectedDish.vegetarian && (
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-none text-xs">
                      🌱 {copy.vegetarian}
                    </Badge>
                  )}
                  {selectedDish.glutenFree && (
                    <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none text-xs">
                      🌾 {copy.glutenFree}
                    </Badge>
                  )}
                </div>

                <p className={cn("text-sm leading-relaxed", moodClasses.muted)}>
                  {dishDesc ||
                    (lang === "en"
                      ? "Freshly prepared with seasonal ingredients."
                      : "Preparado al momento con ingredientes frescos de temporada.")}
                </p>

                {/* MODIFICADORES Y EXTRAS */}
                {selectedDish.modifierGroups.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-border/50">
                    {selectedDish.modifierGroups.map((group) => {
                      const picked = quickSelectedOptions[group.id] ?? [];
                      return (
                        <div key={group.id} className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-extrabold">
                              {localizedText(lang, group.name, group.nameEn)}
                            </p>
                            <span
                              className={cn(
                                "text-[10px] font-bold px-2 py-0.5 rounded-full",
                                group.required
                                  ? "bg-brand/15 text-brand"
                                  : "bg-muted text-muted-foreground",
                              )}
                            >
                              {group.required ? copy.requiredBadge : copy.optionalBadge} ·{" "}
                              {group.multiSelect && (group.maxSelect ?? 0) > 1
                                ? copy.chooseUpTo(group.maxSelect ?? 1)
                                : group.multiSelect
                                  ? copy.optionalBadge
                                  : copy.chooseOne}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-1.5">
                            {group.options.map((opt) => {
                              const isSelected = picked.includes(opt.id);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => toggleQuickModifierOption(group, opt.id)}
                                  className={cn(
                                    "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-all",
                                    isSelected
                                      ? "border-brand bg-brand/10 font-bold"
                                      : cn("hover:border-brand/40", moodClasses.subcard),
                                  )}
                                >
                                  <span>{localizedText(lang, opt.name, opt.nameEn)}</span>
                                  {Number(opt.priceDelta) > 0 && (
                                    <span className="font-mono font-bold text-brand shrink-0">
                                      +{formatPrice(Number(opt.priceDelta))}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedDish.soldOut ? (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-400">
                    🚫 {lang === "en" ? "Currently sold out (out of stock)." : "Platillo temporalmente agotado por falta de insumos."}
                  </div>
                ) : canOrderTakeout ? (
                  <div className="space-y-3 pt-2 border-t border-border/50">
                    <Input
                      value={quickNotes}
                      onChange={(e) => setQuickNotes(e.target.value)}
                      placeholder={
                        lang === "en"
                          ? "Special instructions (optional)..."
                          : "Notas para cocina (opcional)..."
                      }
                      className="h-9 text-xs"
                    />
                    <div className="flex items-center justify-between gap-3">
                      <div className="inline-flex items-center gap-2 rounded-full border px-2 py-1">
                        <button
                          type="button"
                          onClick={() => setQuickQty((q) => Math.max(1, q - 1))}
                          aria-label="Restar cantidad"
                          className="size-7 rounded-full flex items-center justify-center hover:bg-muted"
                        >
                          <MinusIcon className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-sm font-bold">
                          {quickQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuickQty((q) => Math.min(20, q + 1))}
                          aria-label="Sumar cantidad"
                          className="size-7 rounded-full flex items-center justify-center hover:bg-muted"
                        >
                          <PlusIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <Button
                        type="button"
                        onClick={handleQuickViewAddToTakeout}
                        className="flex-1 bg-brand hover:bg-brand/90 text-brand-foreground font-bold"
                      >
                        {copy.addToOrder} · {formatPrice(quickUnitPrice * quickQty)}
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="pt-2 border-t border-border/50 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedDish(null)}
                  >
                    {lang === "en" ? "Close" : "Cerrar"}
                  </Button>
                  <Button
                    asChild
                    variant={canOrderTakeout ? "outline" : "default"}
                    size="sm"
                    className={cn(
                      !canOrderTakeout && "bg-brand hover:bg-brand/90 text-brand-foreground font-bold",
                    )}
                    onClick={() => setSelectedDish(null)}
                  >
                    <a href="#mesas">
                      {lang === "en" ? "Choose table to order" : "Elegir mesa para ordenar"}
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* BARRA FLOTANTE DEL CARRITO PARA LLEVAR / DOMICILIO */}
      {canOrderTakeout && takeoutCartCount > 0 && (
        <div className="fixed bottom-4 inset-x-0 z-40 px-4 pointer-events-none">
          <div className="max-w-lg mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => setIsCheckoutOpen(true)}
              className="w-full h-13 px-5 rounded-2xl bg-brand hover:bg-brand/95 text-brand-foreground shadow-xl shadow-brand/30 flex items-center justify-between gap-3 font-extrabold transition-transform active:scale-[0.98]"
            >
              <span className="inline-flex items-center gap-2 text-sm">
                <span className="size-6 rounded-full bg-black/20 flex items-center justify-center text-xs font-black">
                  {takeoutCartCount}
                </span>
                {copy.yourOrder}
              </span>
              <span className="font-mono text-sm">
                {formatPrice(takeoutSubtotal)} →
              </span>
            </button>
          </div>
        </div>
      )}

      {/* DRAWER / MODAL DE CHECKOUT PARA LLEVAR (PICK-UP) Y DOMICILIO */}
      {isCheckoutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={copy.yourOrder}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsCheckoutOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ borderRadius: "var(--card-radius)" }}
            className={cn(
              "max-w-lg w-full max-h-[92vh] flex flex-col border overflow-hidden shadow-2xl",
              moodClasses.card,
            )}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
              <div>
                <h2 className="text-lg font-black" style={{ fontFamily: "var(--font-display-family)" }}>
                  {copy.yourOrder} · {displayName}
                </h2>
                <p className={cn("text-xs", moodClasses.muted)}>
                  {lang === "en"
                    ? "Send your order straight to our kitchen."
                    : "Envía tu pedido directo a cocina sin filas."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                aria-label="Cerrar carrito"
                className="size-8 rounded-full hover:bg-muted flex items-center justify-center"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitTakeoutOrder} className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Selector Pick-up vs Domicilio */}
              {pickupEnabled && deliveryEnabled && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderType("PICKUP")}
                    aria-pressed={orderType === "PICKUP"}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-bold transition-all",
                      orderType === "PICKUP"
                        ? "border-brand bg-brand/10 text-brand"
                        : moodClasses.subcard,
                    )}
                  >
                    <ShoppingBagIcon className="w-4 h-4" />
                    {copy.pickupLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderType("DELIVERY")}
                    aria-pressed={orderType === "DELIVERY"}
                    className={cn(
                      "flex items-center justify-center gap-2 rounded-xl border p-3 text-xs font-bold transition-all",
                      orderType === "DELIVERY"
                        ? "border-brand bg-brand/10 text-brand"
                        : moodClasses.subcard,
                    )}
                  >
                    <BikeIcon className="w-4 h-4" />
                    {copy.deliveryLabel}
                    {deliveryFee > 0 && (
                      <span className="opacity-80">+{formatPrice(deliveryFee)}</span>
                    )}
                  </button>
                </div>
              )}

              {/* Artículos del carrito */}
              <div className="space-y-2">
                {takeoutCart.map((item) => (
                  <div
                    key={item.cartKey}
                    className={cn("rounded-xl border p-3 flex items-start justify-between gap-3", moodClasses.subcard)}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold leading-snug">
                        {localizedText(lang, item.dish.name, item.dish.nameEn)}
                      </p>
                      {item.selectedModifiers.length > 0 && (
                        <p className={cn("text-[11px] mt-0.5", moodClasses.muted)}>
                          {item.selectedModifiers.map((m) => m.optionName).join(" · ")}
                        </p>
                      )}
                      {item.notes && (
                        <p className={cn("text-[11px] italic mt-0.5", moodClasses.muted)}>
                          “{item.notes}”
                        </p>
                      )}
                      <p className="text-xs font-mono font-bold text-brand mt-1">
                        {formatPrice(item.unitPrice * item.quantity)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUpdateTakeoutQty(item.cartKey, -1)}
                        aria-label="Quitar uno"
                        className="size-7 rounded-lg border flex items-center justify-center hover:bg-muted"
                      >
                        {item.quantity === 1 ? (
                          <Trash2Icon className="w-3.5 h-3.5 text-rose-500" />
                        ) : (
                          <MinusIcon className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-bold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateTakeoutQty(item.cartKey, 1)}
                        aria-label="Agregar uno"
                        className="size-7 rounded-lg border flex items-center justify-center hover:bg-muted"
                      >
                        <PlusIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Datos del cliente */}
              <div className="space-y-2.5 pt-2 border-t border-border/50">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="takeout-name" className="text-xs font-bold">
                      {lang === "en" ? "Your name *" : "Tu nombre *"}
                    </label>
                    <Input
                      id="takeout-name"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={lang === "en" ? "e.g. Alex Rivera" : "Ej. Ana López"}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="takeout-phone" className="text-xs font-bold">
                      {lang === "en" ? "Phone / WhatsApp *" : "Teléfono / WhatsApp *"}
                    </label>
                    <Input
                      id="takeout-phone"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="55 1234 5678"
                    />
                  </div>
                </div>

                {orderType === "DELIVERY" && (
                  <div className="space-y-1">
                    <label htmlFor="takeout-address" className="text-xs font-bold">
                      {lang === "en" ? "Delivery address *" : "Dirección de entrega *"}
                    </label>
                    <Input
                      id="takeout-address"
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder={
                        lang === "en"
                          ? "Street, number, neighborhood, apt..."
                          : "Calle, número, colonia, departamento..."
                      }
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="takeout-notes" className="text-xs font-bold">
                    {lang === "en" ? "Order notes (optional)" : "Notas del pedido (opcional)"}
                  </label>
                  <Input
                    id="takeout-notes"
                    value={pickupNotes}
                    onChange={(e) => setPickupNotes(e.target.value)}
                    placeholder={
                      lang === "en"
                        ? "Cutlery, buzzer code, arrival time..."
                        : "Cubiertos, referencias de fachada, hora estimada..."
                    }
                  />
                </div>
              </div>

              {/* Cupón promocional */}
              <div className="rounded-xl border p-3 space-y-2">
                <label htmlFor="takeout-coupon" className="text-xs font-bold flex items-center gap-1.5">
                  <TagIcon className="w-3.5 h-3.5 text-brand" />
                  {lang === "en" ? "Promo code (optional)" : "Cupón de descuento (opcional)"}
                </label>
                {appliedTakeoutCoupon?.valid ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs">
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {appliedTakeoutCoupon.code} · -{formatPrice(takeoutDiscount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedTakeoutCoupon(null);
                        setTakeoutCouponInput("");
                        setTakeoutCouponError(null);
                      }}
                      aria-label={lang === "en" ? "Remove coupon" : "Quitar cupón"}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      id="takeout-coupon"
                      value={takeoutCouponInput}
                      onChange={(e) => setTakeoutCouponInput(e.target.value.toUpperCase())}
                      placeholder="BIENVENIDO15"
                      className="h-9 font-mono text-xs uppercase"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!takeoutCouponInput.trim() || isValidatingTakeoutCoupon}
                      onClick={handleValidateTakeoutCoupon}
                      className="h-9 font-bold shrink-0"
                    >
                      {isValidatingTakeoutCoupon ? "…" : lang === "en" ? "Apply" : "Aplicar"}
                    </Button>
                  </div>
                )}
                {takeoutCouponError && (
                  <p className="text-[11px] font-semibold text-destructive">{takeoutCouponError}</p>
                )}
              </div>

              {/* Resumen de totales */}
              <div className="rounded-xl border p-3.5 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className={moodClasses.muted}>{copy.subtotal}</span>
                  <span className="font-mono font-semibold">{formatPrice(takeoutSubtotal)}</span>
                </div>
                {takeoutDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>
                      {lang === "en" ? "Coupon" : "Cupón"} ({appliedTakeoutCoupon?.code})
                    </span>
                    <span className="font-mono">-{formatPrice(takeoutDiscount)}</span>
                  </div>
                )}
                {activeDeliveryFee > 0 && (
                  <div className="flex justify-between">
                    <span className={moodClasses.muted}>
                      {lang === "en" ? "Delivery fee" : "Envío a domicilio"}
                    </span>
                    <span className="font-mono font-semibold">{formatPrice(activeDeliveryFee)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-border/50 text-base font-black">
                  <span>Total</span>
                  <span className="text-brand">{formatPrice(takeoutTotal)}</span>
                </div>
              </div>

              <Button
                type="submit"
                disabled={isSubmittingTakeout || takeoutCart.length === 0}
                className="w-full h-11 bg-brand hover:bg-brand/90 text-brand-foreground font-extrabold"
              >
                {isSubmittingTakeout
                  ? lang === "en"
                    ? "Sending order..."
                    : "Enviando pedido..."
                  : `${copy.confirmTakeoutOrder} · ${formatPrice(takeoutTotal)}`}
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE RESERVACIONES EN LÍNEA Y LISTA DE ESPERA (WAITLIST) */}
      {isReservationOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === "en" ? "Reserve a table or join waitlist" : "Reservar mesa o lista de espera"}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setIsReservationOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ borderRadius: "var(--card-radius)" }}
            className={cn(
              "max-w-md w-full max-h-[90vh] flex flex-col border overflow-hidden shadow-2xl",
              moodClasses.card,
            )}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
              <div>
                <h2 className="text-lg font-black" style={{ fontFamily: "var(--font-display-family)" }}>
                  {lang === "en" ? `Book at ${displayName}` : `Reserva en ${displayName}`}
                </h2>
                <p className={cn("text-xs", moodClasses.muted)}>
                  {lang === "en"
                    ? "Reserve a date & time or join our live waitlist."
                    : "Aparta tu mesa o anótate en lista de espera y te avisamos por WhatsApp."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReservationOpen(false)}
                aria-label="Cerrar reservación"
                className="size-8 rounded-full hover:bg-muted flex items-center justify-center"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>

            {confirmedReservation ? (
              <div className="p-6 text-center space-y-4">
                <CheckCircle2Icon className="w-12 h-12 mx-auto text-emerald-500" />
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-widest text-brand">
                    {confirmedReservation.code}
                  </p>
                  <h3 className="text-xl font-black" style={{ fontFamily: "var(--font-display-family)" }}>
                    {confirmedReservation.entryType === "WAITLIST"
                      ? lang === "en"
                        ? "You are on the waitlist!"
                        : "¡Ya estás en lista de espera!"
                      : lang === "en"
                        ? "Reservation received!"
                        : "¡Reservación registrada!"}
                  </h3>
                  <p className={cn("text-xs", moodClasses.muted)}>
                    {confirmedReservation.customerName} · {confirmedReservation.partySize}{" "}
                    {lang === "en" ? "guests" : "personas"}
                    {confirmedReservation.reservedDate && confirmedReservation.reservedTime
                      ? ` · ${confirmedReservation.reservedDate} ${confirmedReservation.reservedTime}`
                      : ""}
                  </p>
                </div>
                <p className={cn("text-xs rounded-xl border p-3", moodClasses.subcard)}>
                  {lang === "en"
                    ? "We will send you a WhatsApp message as soon as your table is ready."
                    : "Te enviaremos un mensaje por WhatsApp en cuanto tu mesa esté confirmada y lista."}
                </p>
                <Button
                  type="button"
                  onClick={() => setIsReservationOpen(false)}
                  className="w-full bg-brand hover:bg-brand/90 text-brand-foreground font-bold"
                >
                  {lang === "en" ? "Done" : "Listo"}
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmitReservation} className="p-5 space-y-3.5 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={reservationType === "RESERVATION"}
                    onClick={() => setReservationType("RESERVATION")}
                    className={cn(
                      "rounded-xl border p-2.5 text-xs font-bold transition-all",
                      reservationType === "RESERVATION"
                        ? "border-brand bg-brand/15 text-brand"
                        : moodClasses.subcard,
                    )}
                  >
                    📅 {lang === "en" ? "Book a date" : "Reservar fecha"}
                  </button>
                  <button
                    type="button"
                    aria-pressed={reservationType === "WAITLIST"}
                    onClick={() => setReservationType("WAITLIST")}
                    className={cn(
                      "rounded-xl border p-2.5 text-xs font-bold transition-all",
                      reservationType === "WAITLIST"
                        ? "border-brand bg-brand/15 text-brand"
                        : moodClasses.subcard,
                    )}
                  >
                    ⏳ {lang === "en" ? "Join waitlist now" : "Lista de espera hoy"}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="pub-res-name" className="text-xs font-bold">
                      {lang === "en" ? "Full name *" : "Tu nombre *"}
                    </label>
                    <Input
                      id="pub-res-name"
                      required
                      value={resName}
                      onChange={(e) => setResName(e.target.value)}
                      placeholder={lang === "en" ? "e.g. Sofia Torres" : "Ej. Sofía Torres"}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="pub-res-phone" className="text-xs font-bold">
                      {lang === "en" ? "WhatsApp / Phone *" : "WhatsApp / Teléfono *"}
                    </label>
                    <Input
                      id="pub-res-phone"
                      required
                      value={resPhone}
                      onChange={(e) => setResPhone(e.target.value)}
                      placeholder="55 1234 5678"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="pub-res-party" className="text-xs font-bold">
                      {lang === "en" ? "Guests *" : "Personas *"}
                    </label>
                    <Input
                      id="pub-res-party"
                      type="number"
                      min={1}
                      max={30}
                      required
                      value={resPartySize}
                      onChange={(e) => setResPartySize(e.target.value)}
                    />
                  </div>
                  {reservationType === "RESERVATION" && (
                    <>
                      <div className="space-y-1">
                        <label htmlFor="pub-res-date" className="text-xs font-bold">
                          {lang === "en" ? "Date *" : "Fecha *"}
                        </label>
                        <Input
                          id="pub-res-date"
                          type="date"
                          required
                          value={resDate}
                          onChange={(e) => setResDate(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="pub-res-time" className="text-xs font-bold">
                          {lang === "en" ? "Time *" : "Hora *"}
                        </label>
                        <Input
                          id="pub-res-time"
                          type="time"
                          required
                          value={resTime}
                          onChange={(e) => setResTime(e.target.value)}
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-1">
                  <label htmlFor="pub-res-notes" className="text-xs font-bold">
                    {lang === "en" ? "Special requests (optional)" : "Comentarios (opcional)"}
                  </label>
                  <Input
                    id="pub-res-notes"
                    value={resNotes}
                    onChange={(e) => setResNotes(e.target.value)}
                    placeholder={
                      lang === "en"
                        ? "Birthday, terrace, baby chair..."
                        : "Cumpleaños, terraza, silla para bebé..."
                    }
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isSubmittingRes}
                  className="w-full h-11 bg-brand hover:bg-brand/90 text-brand-foreground font-extrabold"
                >
                  {isSubmittingRes
                    ? lang === "en"
                      ? "Sending..."
                      : "Enviando..."
                    : reservationType === "WAITLIST"
                      ? lang === "en"
                        ? "Join Waitlist"
                        : "Anotarme en Lista de Espera"
                      : lang === "en"
                        ? "Confirm Reservation"
                        : "Confirmar Reservación"}
                </Button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE TARJETA DE SELLOS DIGITAL (LEALTAD SIN APP) */}
      <LoyaltyCardModal
        slug={slug}
        restaurantName={displayName}
        isOpen={isLoyaltyOpen}
        onClose={() => setIsLoyaltyOpen(false)}
        lang={lang}
        defaultStampsTarget={catalog?.loyaltyStampsTarget ?? 6}
        defaultRewardTitle={catalog?.loyaltyRewardTitle ?? "Postre o bebida de cortesía"}
      />

      {/* MODAL DE PAGO EN LÍNEA CON MERCADO PAGO PARA PEDIDOS PARA LLEVAR / DOMICILIO */}
      {activeTakeout && (
        <MercadoPagoQrModal
          isOpen={isTakeoutMpOpen}
          onClose={() => setIsTakeoutMpOpen(false)}
          orderId={activeTakeout.id}
          tipPercent={0}
          publicSlug={slug}
          publicTakeoutFolio={activeTakeout.folio}
          onPaid={async () => {
            setIsTakeoutMpOpen(false);
            await refreshActiveTakeout();
            toast.success(
              lang === "en"
                ? "Payment confirmed! Thank you for your order."
                : "¡Pago confirmado! Gracias por tu pedido.",
            );
          }}
        />
      )}
    </div>
  );
}
