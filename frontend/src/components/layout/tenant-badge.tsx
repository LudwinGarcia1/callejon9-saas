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
        <Skeleton className={isSmall ? "size-[34px] rounded-md" : "size-9 rounded-md"} />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-2.5 w-20" />
        </div>
      </div>
    );
  }

  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={restaurantName ?? "Logo"}
          className={cn(
            "shrink-0 rounded-md object-cover border border-brand/20 shadow-xs",
            isSmall ? "size-[34px]" : "size-9",
          )}
        />
      ) : (
        <div
          className={cn(
            "flex shrink-0 items-center justify-center rounded-md bg-brand font-display text-brand-foreground shadow-xs",
            isSmall ? "size-[34px] text-[18px]" : "size-9 text-[20px]",
          )}
          aria-hidden
        >
          {monogramOf(restaurantName)}
        </div>
      )}
      <div className="min-w-0">
        <p
          className={cn(
            "truncate font-display leading-[1.15]",
            isSmall ? "text-[16px]" : "text-[17px]",
          )}
        >
          {restaurantName ?? "RestoHub"}
        </p>
        {slogan ? (
          <p className="eyebrow truncate tracking-[0.06em] text-muted-foreground italic text-[11px]">
            {slogan}
          </p>
        ) : slug ? (
          <p className="eyebrow truncate tracking-[0.08em]">{slug}</p>
        ) : null}
      </div>
    </div>
  );
}
