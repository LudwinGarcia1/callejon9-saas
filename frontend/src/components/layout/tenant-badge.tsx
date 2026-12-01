import { Skeleton } from "@/components/ui/skeleton";
import { monogramOf } from "@/lib/tenant-theme";
import { cn } from "@/lib/utils";

interface TenantBadgeProps {
  restaurantName: string | undefined;
  slug?: string | undefined;
  logoUrl?: string | null | undefined;
  slogan?: string | null | undefined;
  isLoading?: boolean;
  /** Version compacta para el header horizontal de tablet. */
  size?: "default" | "sm";
  className?: string;
}

/**
 * Identidad del restaurante: logo o monograma sobre el color de marca mas nombre y
 * slug/eslogan. Si hay imagen de logo, se renderiza respetando el tamaño del badge;
 * en caso contrario, se genera el monograma con la tipografia y paleta de marca.
 */
export function TenantBadge({
  restaurantName,
  slug,
  logoUrl,
  slogan,
  isLoading = false,
  size = "default",
  className,
}: TenantBadgeProps) {
  const isSmall = size === "sm";

  if (isLoading) {
    return (
      <div className={cn("flex items-center gap-2.5", className)}>
        <Skeleton className={isSmall ? "size-9 rounded-[var(--radius-lg)]" : "size-11 rounded-[var(--radius-lg)]"} />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-2.5 w-20" />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={restaurantName ?? "Logo"}
          className={cn(
            "shrink-0 rounded-[var(--radius-lg)] object-cover bg-card p-0.5 border border-brand/30 shadow-xs transition-transform duration-200 hover:scale-105",
            isSmall ? "size-9" : "size-11",
          )}
        />
      ) : (
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-[var(--radius-lg)] bg-brand font-display font-semibold text-brand-foreground shadow-xs transition-transform duration-200 hover:scale-105",
            isSmall ? "size-9 text-[18px]" : "size-11 text-[22px]",
          )}
          aria-hidden
        >
          {monogramOf(restaurantName)}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate font-display font-semibold tracking-tight text-foreground leading-[1.15]",
            isSmall ? "text-[15px]" : "text-[18px]",
          )}
        >
          {restaurantName ?? "RestoHub"}
        </p>
        {slogan ? (
          <p className="truncate text-[11px] font-medium text-brand/90 italic tracking-tight">
            {slogan}
          </p>
        ) : slug ? (
          <p className="eyebrow truncate tracking-[0.08em]">{slug}</p>
        ) : null}
      </div>
    </div>
  );
}
