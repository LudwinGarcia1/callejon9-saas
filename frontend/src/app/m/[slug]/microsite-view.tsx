"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  CameraIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  FlameIcon,
  MapPinIcon,
  MoonIcon,
  PhoneIcon,
  QrCodeIcon,
  SearchIcon,
  Share2Icon,
  SparklesIcon,
  StarIcon,
  SunIcon,
  UtensilsCrossedIcon,
  WifiIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { getCategoryEmoji, getFoodVisual } from "@/lib/food-images";
import { evaluateOpenStatus } from "@/lib/opening-hours";
import { identityStyle, monogramOf, resolveIdentity } from "@/lib/tenant-theme";
import { cn } from "@/lib/utils";

export interface PublicCatalogProduct {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  categoryId: string;
  imageUrl?: string | null;
  originalPrice?: number | null;
  featured?: boolean;
  spicy?: boolean;
  vegetarian?: boolean;
  glutenFree?: boolean;
  isNew?: boolean;
}

export interface PublicMicrositeCatalog {
  restaurantName: string;
  slug: string;
  categories: { id: string; name: string }[];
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
  name: string;
  description: string;
  price: number;
  imageUrl: string | null;
  originalPrice: number | null;
  featured: boolean;
  spicy: boolean;
  vegetarian: boolean;
  glutenFree: boolean;
  isNew: boolean;
}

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

  // Filtros de la carta pública exploratoria
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [dietaryFilter, setDietaryFilter] = useState<
    "ALL" | "FEATURED" | "OFFERS" | "VEGETARIAN" | "SPICY" | "GLUTEN_FREE"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedDish, setSelectedDish] = useState<MappedDish | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [manualTable, setManualTable] = useState<string>("");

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

  const identity = useMemo(() => resolveIdentity(catalog ?? slug), [catalog, slug]);
  const themeStyle = useMemo(() => identityStyle(identity), [identity]);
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
    const catMap = new Map((catalog.categories || []).map((c) => [c.id, c.name]));
    return (catalog.products || []).map((p) => ({
      id: p.id,
      categoryId: p.categoryId,
      categoryName: catMap.get(p.categoryId) || "General",
      name: p.name,
      description: p.description || "",
      price: Number(p.price),
      imageUrl: p.imageUrl ?? null,
      originalPrice: p.originalPrice != null ? Number(p.originalPrice) : null,
      featured: Boolean(p.featured),
      spicy: Boolean(p.spicy),
      vegetarian: Boolean(p.vegetarian),
      glutenFree: Boolean(p.glutenFree),
      isNew: Boolean(p.isNew),
    }));
  }, [catalog]);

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
      if (q && !d.name.toLowerCase().includes(q) && !d.description.toLowerCase().includes(q)) {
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

          {/* Barra superior flotante: Badge + Acciones de tema y compartir */}
          <div className="absolute top-4 inset-x-0 px-4 sm:px-6 max-w-5xl mx-auto flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white tracking-wide">
              <SparklesIcon className="w-3 h-3 text-brand" />
              Sitio Oficial
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShare}
                aria-label="Compartir micro-sitio"
                className="h-9 px-3 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/15 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors active:scale-95"
              >
                <Share2Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Compartir</span>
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
                      <span>{openStatus.badgeLabel}</span>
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
                    {dishes.length} {dishes.length === 1 ? "platillo" : "platillos"} en carta
                  </span>
                  {activeTables.length > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-semibold">
                      <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Auto-pedido QR activo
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
                  Explorar carta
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
                  Ordenar desde mi mesa
                </a>
              </Button>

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
                    Cómo llegar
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
                    Llamar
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
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => setSelectedDish(dish)}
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
                        alt={dish.name}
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
                              ✨ Nuevo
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
                          {dish.categoryName}
                        </p>
                        <h3
                          className="text-base font-extrabold leading-snug mt-0.5 group-hover:text-brand transition-colors"
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          {dish.name}
                        </h3>
                        {dish.description && (
                          <p className={cn("text-xs mt-1 line-clamp-2", moodClasses.muted)}>
                            {dish.description}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-border/40">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-base font-black text-brand">
                            ${dish.price.toFixed(2)}
                          </span>
                          {discountPct !== null && dish.originalPrice != null && (
                            <span className="text-xs line-through opacity-50 tabular-nums">
                              ${dish.originalPrice.toFixed(2)}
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
                        ${dish.price.toFixed(2)} MXN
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
                Carta Digital
              </span>
              <h2
                className="text-2xl sm:text-3xl font-black tracking-tight mt-0.5"
                style={{ fontFamily: "var(--font-display-family)" }}
              >
                Explora nuestro menú
              </h2>
            </div>

            <div className="relative w-full sm:w-72">
              <SearchIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar platillo o ingrediente..."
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
                🍽️ Todos ({dishes.length})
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
                  {getCategoryEmoji(cat.name)} {cat.name} ({cat.count})
                </button>
              ))}
            </div>
          )}

          {/* Filtros gastronómicos rápidos */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {[
              { id: "ALL", label: "Todos", icon: "✨" },
              { id: "FEATURED", label: "Del Chef", icon: "⭐" },
              ...(hasOfferDishes ? [{ id: "OFFERS", label: "Ofertas", icon: "🏷️" }] : []),
              { id: "VEGETARIAN", label: "Vegetarianos", icon: "🌱" },
              { id: "SPICY", label: "Picantes", icon: "🌶️" },
              ...(hasGlutenFreeDishes ? [{ id: "GLUTEN_FREE", label: "Sin gluten", icon: "🌾" }] : []),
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
              <p className="text-sm font-bold">No encontramos platillos con ese filtro</p>
              <p className={cn("text-xs", moodClasses.muted)}>
                Prueba limpiar la búsqueda o seleccionar otra categoría.
              </p>
            </div>
          ) : identity.menuLayout === "bistro" ? (
            <div className="space-y-2">
              {filteredDishes.map((dish) => {
                const visual = getFoodVisual(dish.name, dish.categoryName);
                const discountPct = getDiscountPercent(dish.price, dish.originalPrice);
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => setSelectedDish(dish)}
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
                        alt={dish.name}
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
                          {dish.name}
                        </h3>
                        {dish.featured && <span className="text-[10px] font-bold text-brand">⭐ Chef</span>}
                        {dish.isNew && <span className="text-[10px] font-bold text-violet-500">✨ Nuevo</span>}
                        {dish.spicy && <span className="text-[10px]">🌶️</span>}
                        {dish.vegetarian && <span className="text-[10px]">🌱</span>}
                        {dish.glutenFree && <span className="text-[10px]">🌾</span>}
                      </div>
                      <p className={cn("text-xs truncate mt-0.5", moodClasses.muted)}>
                        {dish.description || dish.categoryName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {discountPct !== null && dish.originalPrice != null && (
                        <div className="text-[10px] line-through opacity-50 tabular-nums">
                          ${dish.originalPrice.toFixed(2)}
                        </div>
                      )}
                      <span className="text-sm font-black text-brand">${dish.price.toFixed(2)}</span>
                    </div>
                  </button>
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
                return (
                  <button
                    key={dish.id}
                    type="button"
                    onClick={() => setSelectedDish(dish)}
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
                          alt={dish.name}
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
                          {dish.name}
                        </h3>
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          {dish.featured && (
                            <Badge className="bg-brand/15 text-brand border-none text-[10px] font-bold px-1.5 py-0">
                              ⭐ Chef
                            </Badge>
                          )}
                          {dish.isNew && (
                            <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-300 border-none text-[10px] font-bold px-1.5 py-0">
                              ✨ Nuevo
                            </Badge>
                          )}
                          {dish.spicy && (
                            <Badge className="bg-red-500/15 text-red-600 dark:text-red-400 border-none text-[10px] font-bold px-1.5 py-0">
                              🌶️ Picante
                            </Badge>
                          )}
                          {dish.vegetarian && (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-none text-[10px] font-bold px-1.5 py-0">
                              🌱 Veg
                            </Badge>
                          )}
                          {dish.glutenFree && (
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none text-[10px] font-bold px-1.5 py-0">
                              🌾 Sin gluten
                            </Badge>
                          )}
                        </div>
                        <p className={cn("text-xs mt-1.5 line-clamp-2 leading-relaxed", moodClasses.muted)}>
                          {dish.description || "Preparado al momento con ingredientes seleccionados."}
                        </p>
                      </div>

                      <div className="flex items-baseline gap-2 pt-2 border-t border-border/40">
                        <span className="text-base font-black text-brand">
                          ${dish.price.toFixed(2)} <span className="text-[11px] font-normal opacity-70">MXN</span>
                        </span>
                        {discountPct !== null && dish.originalPrice != null && (
                          <span className="text-xs line-through opacity-50 tabular-nums">
                            ${dish.originalPrice.toFixed(2)}
                          </span>
                        )}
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
                          alt={dish.name}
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
                  </button>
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
                        ${dish.originalPrice.toFixed(2)}
                      </div>
                    )}
                    <span className="text-lg font-black text-brand">${dish.price.toFixed(2)} MXN</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-brand hover:bg-brand/90 text-brand-foreground font-bold"
                    onClick={() => {
                      setLightboxIndex(null);
                      setSelectedDish(dish);
                    }}
                  >
                    Ver platillo
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL QUICK VIEW DEL PLATILLO */}
      {selectedDish && (() => {
        const visual = getFoodVisual(selectedDish.name, selectedDish.categoryName);
        const discountPct = getDiscountPercent(selectedDish.price, selectedDish.originalPrice);
        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedDish(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{ borderRadius: "var(--card-radius)" }}
              className={cn("max-w-md w-full border overflow-hidden shadow-2xl", moodClasses.card)}
            >
              <div className="relative h-52 w-full bg-neutral-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveDishImage(selectedDish.imageUrl, visual.image)}
                  onError={handleImgFallback(visual.image)}
                  alt={selectedDish.name}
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
                    {selectedDish.categoryName}
                  </p>
                  <h3 className="text-xl font-black leading-tight" style={{ fontFamily: "var(--font-display-family)" }}>
                    {selectedDish.name}
                  </h3>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-black text-brand">
                    ${selectedDish.price.toFixed(2)} MXN
                  </span>
                  {discountPct !== null && selectedDish.originalPrice != null && (
                    <>
                      <span className="text-sm line-through opacity-50 tabular-nums">
                        ${selectedDish.originalPrice.toFixed(2)}
                      </span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                        Ahorras ${(selectedDish.originalPrice - selectedDish.price).toFixed(2)}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {selectedDish.featured && (
                    <Badge className="bg-brand/15 text-brand border-none text-xs">⭐ Recomendado del Chef</Badge>
                  )}
                  {selectedDish.isNew && (
                    <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-300 border-none text-xs">✨ Nuevo</Badge>
                  )}
                  {selectedDish.spicy && (
                    <Badge className="bg-red-500/15 text-red-600 dark:text-red-400 border-none text-xs">🌶️ Picante</Badge>
                  )}
                  {selectedDish.vegetarian && (
                    <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-none text-xs">🌱 Vegetariano</Badge>
                  )}
                  {selectedDish.glutenFree && (
                    <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-none text-xs">🌾 Sin gluten</Badge>
                  )}
                </div>

                <p className={cn("text-sm leading-relaxed", moodClasses.muted)}>
                  {selectedDish.description || "Preparado al momento con ingredientes frescos de temporada."}
                </p>

                <div className="pt-2 border-t border-border/50 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedDish(null)}
                  >
                    Cerrar
                  </Button>
                  <Button
                    asChild
                    size="sm"
                    className="bg-brand hover:bg-brand/90 text-brand-foreground font-bold"
                    onClick={() => setSelectedDish(null)}
                  >
                    <a href="#mesas">Elegir mesa para ordenar</a>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
