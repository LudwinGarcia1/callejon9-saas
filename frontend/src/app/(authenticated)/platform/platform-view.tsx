"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScreenShell } from "@/components/layout/screen-shell";
import { useSession } from "@/hooks/use-session";
import { cn } from "@/lib/utils";
import { PlansPanel } from "./plans-panel";
import { RestaurantsPanel } from "./restaurants-panel";
import { TelemetryDashboard } from "./telemetry-dashboard";
import styles from "./telemetry.module.css";

/**
 * Panel de super administrador: telemetria de la plataforma, restaurantes con
 * sus suscripciones (alta, bloqueo administrativo, cambio de plan) y el
 * catalogo de planes.
 *
 * Todo /api/v1/platform/** exige rol SUPER_ADMIN (SecurityConfig y
 * @PreAuthorize); cualquier otro rol recibe 403. Como providers.tsx
 * deliberadamente no redirige en un 403 (para no generar un ciclo con
 * /login), esta pantalla muestra su propio estado honesto, y las pestanas
 * ni siquiera se montan -- ni disparan consultas -- si la sesion ya resuelta
 * no es de super administrador.
 */
export function PlatformView() {
  const { user, isLoading: isSessionLoading } = useSession();
  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  return (
    <ScreenShell
      eyebrow="RestoHub"
      title="Panel de plataforma"
      subtitle="Salud de la plataforma, restaurantes, suscripciones y planes de RestoHub."
    >
      {isSessionLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-40 w-full" />
          ))}
        </div>
      ) : !isSuperAdmin ? (
        <Alert>
          <AlertTitle>Sin permiso</AlertTitle>
          <AlertDescription>
            Esta sección requiere una cuenta de super administrador.
          </AlertDescription>
        </Alert>
      ) : (
        <Tabs defaultValue="restaurants" className={cn(styles.scope, "gap-6")}>
          <TabsList>
            <TabsTrigger value="restaurants">Restaurantes</TabsTrigger>
            <TabsTrigger value="plans">Planes</TabsTrigger>
            <TabsTrigger value="telemetry">Telemetría</TabsTrigger>
          </TabsList>
          <TabsContent value="restaurants">
            <RestaurantsPanel />
          </TabsContent>
          <TabsContent value="plans">
            <PlansPanel />
          </TabsContent>
          <TabsContent value="telemetry">
            <TelemetryDashboard />
          </TabsContent>
        </Tabs>
      )}
    </ScreenShell>
  );
}
