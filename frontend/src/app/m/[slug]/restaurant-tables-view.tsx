"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { QrCodeIcon, UtensilsIcon } from "lucide-react";

import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import type { PublicRestaurantTablesResponse } from "@/lib/types";

/**
 * Portada del QR del restaurante: el comensal que no escaneó el código de su
 * mesa elige aquí su número. Las mesas y el nombre salen del backend, así que
 * solo aparecen las mesas activas que existen y el título es el nombre real.
 */
export function RestaurantTablesView({ slug }: { slug: string }) {
  const query = useQuery({
    queryKey: queryKeys.publicMenu.tables(slug),
    queryFn: () => api.get<PublicRestaurantTablesResponse>(endpoints.publicMenu.tables(slug)),
  });
  const notFound = query.error instanceof ApiError && query.error.status === 404;

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-500/10 via-neutral-950 to-neutral-950 text-neutral-100 flex flex-col justify-between p-6 max-w-2xl mx-auto">
      <div className="pt-8 text-center space-y-4">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/30 mb-2 shadow-lg shadow-amber-500/10">
          <UtensilsIcon className="w-8 h-8" />
        </div>
        <div>
          <span className="text-xs font-black tracking-wider text-amber-400 uppercase bg-amber-500/10 border border-amber-500/20 px-3 py-1 rounded-full">
            RestoHub · Menú Digital & Auto-pedido
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-3 min-h-10">
            {query.data?.restaurantName ?? (query.isPending ? "" : "Menú digital")}
          </h1>
          <p className="text-sm text-neutral-400 mt-2 max-w-md mx-auto">
            Selecciona tu número de mesa para ver la carta gastronómica y ordenar directamente a cocina.
          </p>
        </div>
      </div>

      <div className="my-8" aria-live="polite" aria-busy={query.isPending}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-neutral-200 flex items-center gap-2">
            <QrCodeIcon className="w-4 h-4 text-amber-400" />
            ¿En qué mesa te encuentras?
          </h2>
          {query.data && query.data.tableNumbers.length > 0 && (
            <span className="text-xs text-amber-400/80 font-medium">Toca para abrir menú</span>
          )}
        </div>

        {query.isPending ? (
          <p className="py-10 text-center text-sm text-neutral-400">Cargando las mesas del restaurante…</p>
        ) : notFound ? (
          <p role="alert" className="py-10 text-center text-sm text-neutral-300">
            Este restaurante no existe. Revisa el enlace o escanea el código QR de tu mesa.
          </p>
        ) : query.isError ? (
          <div role="alert" className="py-10 text-center space-y-3">
            <p className="text-sm text-neutral-300">No pudimos cargar las mesas. Revisa tu conexión.</p>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="px-4 py-2 rounded-xl text-sm font-bold bg-amber-500 text-neutral-950 hover:bg-amber-400"
            >
              Reintentar
            </button>
          </div>
        ) : query.data.tableNumbers.length === 0 ? (
          <p className="py-10 text-center text-sm text-neutral-300">
            Este restaurante todavía no tiene mesas disponibles. Pide ayuda al personal.
          </p>
        ) : (
          <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {query.data.tableNumbers.map((tableNum) => (
              <li key={tableNum}>
                <Link
                  href={`/m/${slug}/${tableNum}`}
                  aria-label={`Mesa ${tableNum}`}
                  className="group flex flex-col items-center justify-center p-4 rounded-2xl bg-neutral-900/90 border border-neutral-800 hover:border-amber-500/80 hover:bg-neutral-850 hover:shadow-lg hover:shadow-amber-500/10 transition-all text-center active:scale-95"
                >
                  <span className="text-xs text-neutral-400 group-hover:text-amber-400 font-medium transition-colors">Mesa</span>
                  <span className="text-2xl font-black text-neutral-100 group-hover:text-white transition-colors">{tableNum}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="pb-6 text-center text-xs text-neutral-500 border-t border-neutral-800/80 pt-6">
        <p>Potenciado por <strong className="text-neutral-300">RestoHub</strong> · Plataforma Gastronómica Multi-Tenant</p>
      </div>
    </main>
  );
}
