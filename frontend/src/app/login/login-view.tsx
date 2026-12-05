"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { LockIcon, ShieldCheckIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/shared/field-error";
import { SeasonalBanner } from "@/components/shared/seasonal-banner";
import { ROLE_LANDING_PATH } from "@/hooks/use-session";
import { ApiError, api } from "@/lib/api";
import { PlatformBrand } from "@/components/layout/platform-brand";
import { postLoginPath } from "@/lib/auth-redirect";
import { endpoints } from "@/lib/endpoints";
import { type LoginFieldErrors, validateLogin } from "@/lib/login-validation";
import { queryKeys } from "@/lib/query-keys";
import { identityStyle, monogramOf, resolveIdentity } from "@/lib/tenant-theme";
import type { LoginRequest, LoginResponse, PublicBrandingResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Un 401 de login llega con cuerpo vacio (ver AuthController.onBadCredentials):
 * a proposito no dice si fallo el restaurante, el correo o la contrasena. El
 * mensaje neutral es responsabilidad del frontend.
 */
const LOGIN_FAILED_MESSAGE = "Restaurante, correo o contraseña incorrectos.";

export function LoginView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [clientErrors, setClientErrors] = useState<LoginFieldErrors>({});
  const [unlockSlugInput, setUnlockSlugInput] = useState(false);

  const expired = searchParams.get("expired") === "1";
  const nextPath = searchParams.get("next");
  const brandedSlugParam = (searchParams.get("r") ?? "").trim().toLowerCase();
  const prefilledSlug = brandedSlugParam || (searchParams.get("slug") ?? "").trim().toLowerCase();

  // White-label branding cuando se accede por /login?r=mi-restaurante
  const brandingQuery = useQuery({
    queryKey: ["public-branding", brandedSlugParam],
    queryFn: () => api.get<PublicBrandingResponse>(endpoints.publicMenu.branding(brandedSlugParam)),
    enabled: Boolean(brandedSlugParam),
    retry: false,
    staleTime: 60_000,
  });

  const branding = brandingQuery.data ?? null;
  const identity = useMemo(
    () => (branding ? resolveIdentity(branding) : null),
    [branding],
  );
  const brandStyle = useMemo(
    () => (identity ? identityStyle(identity) : undefined),
    [identity],
  );
  const isBrandedDark = Boolean(branding && identity?.mode === "dark");

  const loginMutation = useMutation({
    mutationFn: (payload: LoginRequest) =>
      api.post<LoginResponse>(endpoints.auth.login(), payload),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.session.me() });
      router.push(postLoginPath(nextPath, ROLE_LANDING_PATH[data.role]));
    },
  });

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    // Si la validacion local falla, la peticion no sale del navegador.
    const result = validateLogin({
      slug: String(formData.get("slug") ?? ""),
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    });

    if (!result.ok) {
      setClientErrors(result.errors);
      loginMutation.reset();
      return;
    }

    setClientErrors({});
    loginMutation.mutate(result.data, {
      // Tras un intento fallido la contrasena no se conserva en el formulario.
      onError: () => {
        const password = form.elements.namedItem("password");
        if (password instanceof HTMLInputElement) {
          password.value = "";
        }
      },
    });
  }

  const apiError = loginMutation.error instanceof ApiError ? loginMutation.error : null;
  const isUnauthorized = apiError?.status === 401;
  // 429: el backend frena el login tras varios intentos fallidos y su
  // mensaje ya dice cuanto esperar (ver LoginAttemptLimiter).
  const isThrottled = apiError?.status === 429;
  const hasFieldErrors = Boolean(apiError?.errors && Object.keys(apiError.errors).length > 0);
  const showLockedSlugChip = Boolean(branding && !unlockSlugInput);

  return (
    <div
      style={brandStyle}
      data-white-label={branding ? branding.slug : undefined}
      data-surface-mood={identity?.surfaceMood}
      data-corner-radius={identity?.cornerRadius}
      className={cn(
        "grid min-h-screen grid-cols-1 bg-card lg:grid-cols-[380px_minmax(0,1fr)]",
        isBrandedDark && "dark bg-background text-foreground",
      )}
    >
      {/* Panel de marca: si entra con /login?r=slug muestra identidad 100% privada del restaurante */}
      {branding && identity ? (
        <aside className="relative flex flex-col justify-between gap-10 overflow-hidden bg-neutral-950 px-8 py-9 text-white">
          {identity.bannerUrl ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={identity.bannerUrl}
                alt={`Portada de ${branding.restaurantName}`}
                className="absolute inset-0 h-full w-full object-cover opacity-50"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, color-mix(in oklch, var(--brand) 38%, rgba(10,10,12,0.84)) 0%, rgba(10,10,12,0.88) 65%, rgba(10,10,12,0.96) 100%)",
                }}
              />
            </>
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(155deg, color-mix(in oklch, var(--brand) 65%, #111114) 0%, #111114 78%)",
              }}
            />
          )}

          <div className="relative z-10 space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wider uppercase backdrop-blur-sm">
              <ShieldCheckIcon className="size-3.5 text-brand" />
              Portal privado del equipo
            </span>

            <div className="flex items-center gap-3.5 pt-1">
              {identity.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={identity.logoUrl}
                  alt={branding.restaurantName}
                  className="size-14 shrink-0 rounded-2xl border border-white/20 bg-white p-1.5 object-contain shadow-lg"
                />
              ) : (
                <div
                  className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-brand text-2xl font-bold text-brand-foreground shadow-lg"
                  style={{ fontFamily: "var(--font-display-family)" }}
                >
                  {monogramOf(branding.restaurantName)}
                </div>
              )}
              <div className="min-w-0">
                <p
                  className="truncate text-2xl font-bold leading-tight text-white"
                  style={{ fontFamily: "var(--font-display-family)" }}
                >
                  {branding.restaurantName}
                </p>
                <p className="mt-0.5 font-mono text-xs text-white/70">/{branding.slug}</p>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex flex-col gap-4">
            {branding.seasonalTheme && (
              <SeasonalBanner
                seasonalTheme={branding.seasonalTheme}
                compact
                className="rounded-xl border border-white/15"
              />
            )}
            <p
              className="text-[26px] leading-[1.18] italic text-white/95 lg:text-[30px]"
              style={{ fontFamily: "var(--font-display-family)" }}
            >
              {identity.slogan?.trim() || "Mesas, cocina y caja conectados en un solo turno."}
            </p>
            <div className="h-px bg-white/20" />
            <p className="text-[13px] leading-[1.6] text-white/75">
              Acceso exclusivo para meseros, cocina, caja y administración de{" "}
              <strong className="text-white">{branding.restaurantName}</strong>.
            </p>
          </div>
        </aside>
      ) : (
        <aside className="flex flex-col justify-between gap-10 bg-primary px-8 py-9 text-primary-foreground">
          <div>
            <PlatformBrand />
            <p className="eyebrow mt-3 tracking-[0.14em] text-primary-foreground/70">
              Operación de restaurantes
            </p>
          </div>
          <div className="flex flex-col gap-[18px]">
            <p className="font-display text-[26px] leading-[1.15] italic lg:text-[32px]">
              Mesas, comandas, cocina y caja en un solo turno.
            </p>
            <div className="h-px bg-primary-foreground/25" />
            <p className="text-[13px] leading-[1.6] text-primary-foreground/80">
              Cada restaurante trabaja aislado: sus datos no se cruzan con los de nadie más, y
              la base de datos lo garantiza.
            </p>
          </div>
        </aside>
      )}

      <div className="flex flex-col justify-center px-6 py-12 sm:px-14">
        <div className="w-full max-w-[420px]">
          <p className="eyebrow tracking-[0.14em] text-brand">
            {branding ? `Acceso · ${branding.restaurantName}` : "Iniciar sesión"}
          </p>
          <h1
            className="mt-1.5 font-display text-[34px] leading-none font-normal sm:text-[40px]"
            style={branding ? { fontFamily: "var(--font-display-family)" } : undefined}
          >
            {branding ? "Bienvenido al turno" : "Bienvenido de vuelta"}
          </h1>
          <p className="mt-2 mb-7 text-sm leading-[1.6] text-muted-foreground text-pretty">
            {branding
              ? "Ingresa con tu correo y contraseña de colaborador para abrir tu estación."
              : "Tu correo es único dentro de tu restaurante, no en toda la plataforma: por eso pedimos el identificador antes."}
          </p>

          {/* noValidate: los mensajes los da validateLogin, no el navegador,
              para que sean los mismos en cualquier dispositivo. */}
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            {expired && (
              <Alert>
                <AlertTitle>Sesión expirada</AlertTitle>
                <AlertDescription>Tu sesión expiró por inactividad.</AlertDescription>
              </Alert>
            )}

            {apiError && (isUnauthorized || !hasFieldErrors) && (
              <Alert variant="destructive">
                <AlertTitle>
                  {isThrottled ? "Demasiados intentos" : "No se pudo iniciar sesión"}
                </AlertTitle>
                <AlertDescription>
                  {isUnauthorized ? LOGIN_FAILED_MESSAGE : apiError.message}
                </AlertDescription>
              </Alert>
            )}

            {showLockedSlugChip && branding ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-brand/30 bg-brand/10 px-3.5 py-2.5">
                <input type="hidden" name="slug" value={branding.slug} />
                <div className="flex min-w-0 items-center gap-2 text-xs">
                  <LockIcon className="size-3.5 shrink-0 text-brand" />
                  <span className="truncate font-semibold text-foreground">
                    {branding.restaurantName}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    ({branding.slug})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setUnlockSlugInput(true)}
                  className="shrink-0 text-xs font-semibold text-brand hover:underline"
                >
                  Cambiar
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-[7px]">
                <Label htmlFor="slug">Restaurante</Label>
                {/* Input compuesto: el prefijo del dominio explica que es el
                    "slug" sin tener que explicarlo con un hint debajo. */}
                <div className="flex h-12 items-center overflow-hidden rounded-md border border-input focus-within:border-brand focus-within:shadow-[0_0_0_3px_color-mix(in_oklch,var(--brand)_12%,transparent)]">
                  <span className="flex h-full shrink-0 items-center border-r border-border px-3 font-mono text-[13px] text-muted-foreground">
                    restohub /
                  </span>
                  <input
                    id="slug"
                    name="slug"
                    required
                    autoComplete="organization"
                    placeholder="mi-restaurante"
                    defaultValue={prefilledSlug}
                    disabled={loginMutation.isPending}
                    className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] outline-none placeholder:text-muted-foreground disabled:opacity-50"
                  />
                </div>
                <FieldError error={apiError} field="slug" message={clientErrors.slug} />
              </div>
            )}

            <div className="flex flex-col gap-[7px]">
              <Label htmlFor="email">Correo</Label>
              <Input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className="h-12"
                disabled={loginMutation.isPending}
              />
              <FieldError error={apiError} field="email" message={clientErrors.email} />
            </div>

            <div className="flex flex-col gap-[7px]">
              <Label htmlFor="password">Contraseña</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  className="h-12 pr-20"
                  disabled={loginMutation.isPending}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-3 flex items-center text-xs text-brand hover:text-brand/80"
                >
                  {showPassword ? "Ocultar" : "Mostrar"}
                </button>
              </div>
              <FieldError error={apiError} field="password" message={clientErrors.password} />
            </div>

            <Button
              type="submit"
              size="lg"
              variant={branding ? "brand" : "default"}
              disabled={loginMutation.isPending}
              className="mt-1.5"
            >
              {loginMutation.isPending ? "Ingresando…" : "Ingresar"}
            </Button>

            {!branding && (
              <p className="text-sm text-muted-foreground">
                ¿No tienes cuenta?{" "}
                <Link
                  href="/signup"
                  className="text-brand underline underline-offset-[3px] hover:text-brand/80"
                >
                  Registra tu restaurante
                </Link>
              </p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
