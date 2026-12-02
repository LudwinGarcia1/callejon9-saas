import type { Metadata } from "next";

import { SiteFooter } from "@/components/marketing/site-footer";
import { SiteHeader } from "@/components/marketing/site-header";
import { StatusView } from "./status-view";

export const metadata: Metadata = {
  title: "Estado del servicio · RestoHub",
  description: "Disponibilidad y tiempos de respuesta de RestoHub en los últimos 90 días.",
};

export default function StatusPage() {
  return (
    <div className="marketing min-h-screen">
      <SiteHeader />
      <main id="contenido">
        <StatusView />
      </main>
      <SiteFooter />
    </div>
  );
}
