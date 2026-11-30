import { Badge } from "@/components/ui/badge";

/** Estado administrativo del restaurante (tenant.active), con texto y no solo color. */
export function TenantActiveBadge({ active }: { active: boolean }) {
  return (
    <Badge variant="tone" data-tone={active ? "green" : "neutral"}>
      {active ? "Activo" : "Desactivado"}
    </Badge>
  );
}
