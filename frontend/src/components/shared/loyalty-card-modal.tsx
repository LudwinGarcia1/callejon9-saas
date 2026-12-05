"use client";

import { useEffect, useState } from "react";
import {
  CheckIcon,
  GiftIcon,
  PhoneIcon,
  SearchIcon,
  SparklesIcon,
  TrophyIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import type { LoyaltyCardResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const STORAGE_PREFIX = "callejon9:loyalty-phone:";

export interface LoyaltyCardModalProps {
  slug: string;
  restaurantName: string;
  isOpen: boolean;
  onClose: () => void;
  lang?: "es" | "en";
  defaultStampsTarget?: number;
  defaultRewardTitle?: string;
}

/**
 * Tarjeta de Sellos Digital (sin app) para comensales en /m/[slug] y /m/[slug]/[table].
 * Permite consultar sellos por teléfono/WhatsApp o inscribirse al instante.
 */
export function LoyaltyCardModal({
  slug,
  restaurantName,
  isOpen,
  onClose,
  lang = "es",
  defaultStampsTarget = 6,
  defaultRewardTitle = "Postre o bebida de cortesía",
}: LoyaltyCardModalProps) {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [card, setCard] = useState<LoyaltyCardResponse | null>(null);
  const [queriedPhone, setQueriedPhone] = useState<string | null>(null);
  const [enrollName, setEnrollName] = useState("");
  const [enrollEmail, setEnrollEmail] = useState("");
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEn = lang === "en";

  useEffect(() => {
    if (!isOpen || typeof window === "undefined") return;
    const saved = window.localStorage.getItem(`${STORAGE_PREFIX}${slug}`);
    if (saved && !phone) {
      setPhone(saved);
    }
  }, [isOpen, slug, phone]);

  if (!isOpen) return null;

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = phone.trim();
    if (cleaned.replace(/\D/g, "").length < 7) {
      setError(
        isEn
          ? "Please enter a valid phone number (at least 7 digits)."
          : "Ingresa un teléfono o WhatsApp válido (mínimo 7 dígitos).",
      );
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<LoyaltyCardResponse>(
        endpoints.publicMenu.loyaltyCard(slug, cleaned),
      );
      setCard(res);
      setQueriedPhone(cleaned);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(`${STORAGE_PREFIX}${slug}`, cleaned);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isEn
            ? "Could not load your loyalty card."
            : "No se pudo consultar tu tarjeta de sellos.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!queriedPhone || !enrollName.trim()) {
      setError(isEn ? "Please enter your name." : "Ingresa tu nombre para activar tu tarjeta.");
      return;
    }
    setEnrolling(true);
    setError(null);
    try {
      const res = await api.post<LoyaltyCardResponse>(endpoints.publicMenu.enrollLoyalty(slug), {
        customerPhone: queriedPhone,
        customerName: enrollName.trim(),
        customerEmail: enrollEmail.trim() || null,
      });
      setCard(res);
      toast.success(
        isEn ? "Digital stamp card activated!" : "¡Tu tarjeta de sellos digital quedó activa!",
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isEn
            ? "Could not enroll right now."
            : "No se pudo completar el registro.",
      );
    } finally {
      setEnrolling(false);
    }
  }

  const target = card?.stampsTarget ?? defaultStampsTarget;
  const rewardTitle = card?.rewardTitle ?? defaultRewardTitle;
  const currentStamps = card?.member?.stamps ?? 0;
  const stampsRemaining = Math.max(0, target - currentStamps);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? "Digital Loyalty Card" : "Tarjeta de Sellos Digital"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-3xl border border-border bg-card text-card-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera estilo tarjeta VIP */}
        <div className="relative bg-gradient-to-br from-brand via-brand/90 to-brand/75 px-5 py-5 text-brand-foreground">
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? "Close" : "Cerrar"}
            className="absolute right-3.5 top-3.5 rounded-full bg-black/20 p-1.5 text-brand-foreground hover:bg-black/35"
          >
            <XIcon className="size-4" />
          </button>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider opacity-90">
            <GiftIcon className="size-4" />
            {isEn ? "Digital Stamp Card" : "Tarjeta de Sellos Digital"}
          </div>
          <h2 className="mt-1 font-display text-2xl font-black leading-tight capitalize">
            {restaurantName}
          </h2>
          <p className="mt-1 text-xs opacity-90">
            {isEn
              ? `Collect ${target} stamps and earn: ${rewardTitle}`
              : `Junta ${target} sellos y gana: ${rewardTitle}`}
          </p>
        </div>

        <div className="flex flex-col gap-4 p-5">
          {/* Buscador por teléfono / WhatsApp */}
          <form onSubmit={handleLookup} className="flex gap-2">
            <div className="relative flex-1">
              <PhoneIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label={isEn ? "Phone or WhatsApp" : "Teléfono o WhatsApp"}
                type="tel"
                placeholder={isEn ? "Your WhatsApp / phone" : "Tu teléfono o WhatsApp"}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="pl-9 font-mono"
              />
            </div>
            <Button type="submit" variant="brand" disabled={loading} className="gap-1.5 font-bold">
              <SearchIcon className="size-4" />
              {loading ? "…" : isEn ? "Check" : "Ver sellos"}
            </Button>
          </form>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive"
            >
              {error}
            </p>
          )}

          {/* Tarjeta visual de sellos */}
          {card && !card.enabled && (
            <p className="rounded-xl border border-border bg-muted/40 p-3 text-center text-xs text-muted-foreground">
              {isEn
                ? "The loyalty program is currently paused at this restaurant."
                : "El programa de lealtad está pausado temporalmente en este restaurante."}
            </p>
          )}

          {card && card.enabled && card.member && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-bold">{card.member.customerName}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {card.member.customerPhone} · {card.member.totalVisits}{" "}
                    {card.member.totalVisits === 1
                      ? isEn
                        ? "visit"
                        : "visita"
                      : isEn
                        ? "visits"
                        : "visitas"}
                  </p>
                </div>
                <span className="rounded-full bg-brand/15 px-3 py-1 font-mono text-xs font-extrabold text-brand">
                  {currentStamps} / {target}
                </span>
              </div>

              {/* Cuadrícula visual de sellos */}
              <div className="grid grid-cols-5 gap-2 rounded-2xl border border-border/80 bg-muted/25 p-3.5 sm:grid-cols-6">
                {Array.from({ length: target }).map((_, idx) => {
                  const filled = idx < currentStamps;
                  return (
                    <div
                      key={idx}
                      className={cn(
                        "flex aspect-square items-center justify-center rounded-full border-2 font-mono text-xs font-bold transition-all",
                        filled
                          ? "border-brand bg-brand text-brand-foreground shadow-sm scale-100"
                          : "border-dashed border-border bg-background/60 text-muted-foreground",
                      )}
                    >
                      {filled ? <CheckIcon className="size-4 stroke-[3]" /> : idx + 1}
                    </div>
                  );
                })}
              </div>

              {card.member.rewardsAvailable > 0 ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-500/12 p-3.5 text-emerald-600 dark:text-emerald-400">
                  <TrophyIcon className="mt-0.5 size-5 shrink-0" />
                  <div className="text-xs">
                    <p className="font-bold">
                      {isEn
                        ? `You have ${card.member.rewardsAvailable} reward(s) ready!`
                        : `¡Tienes ${card.member.rewardsAvailable} premio(s) listo(s) para canjear!`}
                    </p>
                    <p className="mt-0.5 opacity-90">
                      {isEn
                        ? `Show this screen at checkout to redeem: ${rewardTitle}`
                        : `Muestra tu número en caja para disfrutar: ${rewardTitle}`}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-center text-xs text-muted-foreground">
                  {isEn
                    ? `${stampsRemaining} more stamp(s) to unlock: `
                    : `Te faltan ${stampsRemaining} sello(s) para ganar: `}
                  <strong className="text-foreground">{rewardTitle}</strong>
                </p>
              )}
            </div>
          )}

          {/* Formulario de inscripción rápida si el teléfono aún no existe */}
          {card && card.enabled && !card.member && (
            <form
              onSubmit={handleEnroll}
              className="flex flex-col gap-3 rounded-2xl border border-brand/30 bg-brand/5 p-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-brand">
                <SparklesIcon className="size-4" />
                {isEn
                  ? "Activate your free stamp card in 5 seconds"
                  : "Activa tu tarjeta de sellos gratis en 5 segundos"}
              </div>
              <Input
                aria-label={isEn ? "Your name" : "Tu nombre"}
                placeholder={isEn ? "Your name *" : "Tu nombre *"}
                value={enrollName}
                onChange={(e) => setEnrollName(e.target.value)}
                required
              />
              <Input
                aria-label={isEn ? "Email (optional)" : "Correo (opcional)"}
                type="email"
                placeholder={isEn ? "Email (optional)" : "Correo electrónico (opcional)"}
                value={enrollEmail}
                onChange={(e) => setEnrollEmail(e.target.value)}
              />
              <Button type="submit" variant="brand" disabled={enrolling} className="w-full font-bold">
                {enrolling
                  ? isEn
                    ? "Activating…"
                    : "Activando…"
                  : isEn
                    ? "Activate my digital card"
                    : "Activar mi tarjeta gratis"}
              </Button>
            </form>
          )}

          {!card && (
            <p className="text-center text-xs text-muted-foreground">
              {isEn
                ? "No app download required. Earn stamps automatically on takeout orders or by sharing your number at checkout."
                : "Sin descargar apps. Acumula sellos automáticamente en pedidos Para Llevar o dando tu número al pagar en caja."}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
