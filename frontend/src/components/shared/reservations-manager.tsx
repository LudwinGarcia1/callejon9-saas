"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClockIcon,
  CheckIcon,
  ClockIcon,
  MessageCircleIcon,
  PlusIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSession } from "@/hooks/use-session";
import { ApiError, api } from "@/lib/api";
import { endpoints } from "@/lib/endpoints";
import { queryKeys } from "@/lib/query-keys";
import type {
  CreateReservationRequest,
  ReservationEntryType,
  ReservationResponse,
  ReservationStatus,
  TableResponse,
  UpdateReservationRequest,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_META: Record<ReservationStatus, { label: string; className: string }> = {
  PENDING: {
    label: "Pendiente",
    className: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  },
  CONFIRMED: {
    label: "Confirmada",
    className: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  },
  WAITING: {
    label: "En espera",
    className: "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30",
  },
  NOTIFIED: {
    label: "Avisado WhatsApp",
    className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  },
  SEATED: {
    label: "En mesa",
    className: "bg-muted text-muted-foreground border-border",
  },
  CANCELED: {
    label: "Cancelada",
    className: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
  },
};

function buildWhatsAppReadyLink(
  phone: string,
  customerName: string,
  restaurantName: string,
  tableNumber: number | null,
): string | null {
  const digits = phone.replace(/[^0-9]/g, "");
  if (!digits) return null;
  const tableText = tableNumber ? ` (Mesa ${tableNumber})` : "";
  const message = `Hola ${customerName}, ¡tu mesa${tableText} en ${restaurantName} ya está lista! Te esperamos en recepción.`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function ReservationsManager({ compact = false }: { compact?: boolean }) {
  const { user } = useSession();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ReservationEntryType>("RESERVATION");
  const [showNewForm, setShowNewForm] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [reservedDate, setReservedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reservedTime, setReservedTime] = useState("20:00");
  const [notes, setNotes] = useState("");

  const reservationsQuery = useQuery({
    queryKey: queryKeys.reservations.all(),
    queryFn: () => api.get<ReservationResponse[]>(endpoints.reservations.list()),
    refetchInterval: 15_000,
  });

  const tablesQuery = useQuery({
    queryKey: queryKeys.tables.all(),
    queryFn: () => api.get<TableResponse[]>(endpoints.tables.list()),
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateReservationRequest) =>
      api.post<ReservationResponse>(endpoints.reservations.create(), payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reservations.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.tables.all() });
      toast.success(
        created.entryType === "WAITLIST"
          ? `${created.customerName} anotado en Lista de Espera (${created.code}).`
          : `Reservación ${created.code} registrada para ${created.customerName}.`,
      );
      setCustomerName("");
      setCustomerPhone("");
      setPartySize("2");
      setNotes("");
      setShowNewForm(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "No se pudo registrar la entrada.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateReservationRequest }) =>
      api.patch<ReservationResponse>(endpoints.reservations.update(id), payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reservations.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.tables.all() });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "No se pudo actualizar la reservación.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.del<void>(endpoints.reservations.remove(id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.reservations.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.tables.all() });
      toast.success("Registro eliminado.");
    },
  });

  const allEntries = useMemo(() => reservationsQuery.data ?? [], [reservationsQuery.data]);
  const reservationEntries = useMemo(
    () => allEntries.filter((e) => e.entryType === "RESERVATION"),
    [allEntries],
  );
  const waitlistEntries = useMemo(
    () => allEntries.filter((e) => e.entryType === "WAITLIST"),
    [allEntries],
  );
  const visibleEntries = activeTab === "RESERVATION" ? reservationEntries : waitlistEntries;

  const assignableTables = useMemo(
    () => (tablesQuery.data ?? []).filter((t) => t.active && (t.status === "FREE" || t.status === "RESERVED")),
    [tablesQuery.data],
  );

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    createMutation.mutate({
      entryType: activeTab,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      partySize: Math.max(1, Number(partySize) || 2),
      reservedDate: activeTab === "RESERVATION" ? reservedDate : null,
      reservedTime: activeTab === "RESERVATION" ? reservedTime : null,
      notes: notes.trim() || null,
    });
  }

  function handleNotifyWhatsApp(entry: ReservationResponse) {
    updateMutation.mutate(
      { id: entry.id, payload: { status: "NOTIFIED" } },
      {
        onSuccess: () => {
          toast.success(`Estado actualizado a "Avisado" para ${entry.customerName}.`);
        },
      },
    );
    const link = buildWhatsAppReadyLink(
      entry.customerPhone,
      entry.customerName,
      user?.restaurantName || "nuestro restaurante",
      entry.tableNumber,
    );
    if (link && typeof window !== "undefined") {
      window.open(link, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <Card className={cn("border-border/80", compact && "shadow-none border-none bg-transparent")}>
      <CardHeader className={cn(compact && "px-0 pt-0")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
              <CalendarClockIcon className="size-5 text-brand" />
              Reservaciones y Lista de Espera (Waitlist)
            </CardTitle>
            <CardDescription>
              Asigna mesas (cambia automáticamente a Reservada) y avisa por WhatsApp en 1 clic.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="gap-1.5"
          >
            {showNewForm ? <XIcon className="size-3.5" /> : <PlusIcon className="size-3.5" />}
            {showNewForm
              ? "Cerrar"
              : activeTab === "WAITLIST"
              ? "Anotar en espera"
              : "Nueva reservación"}
          </Button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={activeTab === "RESERVATION"}
            onClick={() => setActiveTab("RESERVATION")}
            className={cn(
              "rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all",
              activeTab === "RESERVATION"
                ? "border-brand bg-brand text-brand-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            📅 Reservaciones ({reservationEntries.filter((e) => e.status !== "CANCELED" && e.status !== "SEATED").length})
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "WAITLIST"}
            onClick={() => setActiveTab("WAITLIST")}
            className={cn(
              "rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all",
              activeTab === "WAITLIST"
                ? "border-brand bg-brand text-brand-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            ⏳ Lista de Espera ({waitlistEntries.filter((e) => e.status === "WAITING" || e.status === "NOTIFIED").length})
          </button>
        </div>
      </CardHeader>

      <CardContent className={cn("space-y-4", compact && "px-0")}>
        {showNewForm && (
          <form
            onSubmit={handleCreate}
            className="grid grid-cols-1 gap-3 rounded-xl border border-brand/30 bg-brand/5 p-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <div className="space-y-1">
              <Label htmlFor="res-name" className="text-xs">Nombre del comensal *</Label>
              <Input
                id="res-name"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ej. Laura Gómez"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-phone" className="text-xs">Teléfono / WhatsApp *</Label>
              <Input
                id="res-phone"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="5215512345678"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="res-party" className="text-xs">Personas *</Label>
              <Input
                id="res-party"
                type="number"
                min={1}
                max={30}
                required
                value={partySize}
                onChange={(e) => setPartySize(e.target.value)}
                className="h-9 text-xs"
              />
            </div>
            {activeTab === "RESERVATION" && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="res-date" className="text-xs">Fecha *</Label>
                  <Input
                    id="res-date"
                    type="date"
                    required
                    value={reservedDate}
                    onChange={(e) => setReservedDate(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="res-time" className="text-xs">Hora *</Label>
                  <Input
                    id="res-time"
                    type="time"
                    required
                    value={reservedTime}
                    onChange={(e) => setReservedTime(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </>
            )}
            <div className="space-y-1">
              <Label htmlFor="res-notes" className="text-xs">Notas (opcional)</Label>
              <Input
                id="res-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Terraza, cumpleaños, silla bebé..."
                className="h-9 text-xs"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <Button type="submit" variant="brand" size="sm" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Guardando…" : "Registrar"}
              </Button>
            </div>
          </form>
        )}

        {reservationsQuery.isLoading ? (
          <p className="text-xs text-muted-foreground">Cargando agenda…</p>
        ) : visibleEntries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/80 py-10 text-center text-xs text-muted-foreground">
            {activeTab === "RESERVATION"
              ? "Aún no hay reservaciones registradas. Tus clientes pueden reservar directo desde tu Micro-sitio."
              : "La lista de espera está vacía."}
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleEntries.map((entry) => {
              const meta = STATUS_META[entry.status];
              const isActive = entry.status !== "SEATED" && entry.status !== "CANCELED";
              return (
                <div
                  key={entry.id}
                  className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-brand">{entry.code}</span>
                      <span className="font-bold text-sm text-foreground">{entry.customerName}</span>
                      <Badge className={cn("border text-[10px] font-bold", meta.className)}>
                        {meta.label}
                      </Badge>
                      {entry.tableNumber && (
                        <Badge variant="outline" className="text-[10px] font-mono">
                          Mesa {entry.tableNumber}
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <UsersIcon className="size-3" /> {entry.partySize}{" "}
                        {entry.partySize === 1 ? "persona" : "personas"}
                      </span>
                      {entry.reservedDate && entry.reservedTime && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <ClockIcon className="size-3" /> {entry.reservedDate} · {entry.reservedTime}
                        </span>
                      )}
                      <span className="font-mono">{entry.customerPhone}</span>
                    </div>
                    {entry.notes && (
                      <p className="text-xs italic text-muted-foreground">“{entry.notes}”</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {isActive && (
                      <>
                        <select
                          aria-label={`Asignar mesa a ${entry.customerName}`}
                          value={entry.tableId ?? ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateMutation.mutate(
                              {
                                id: entry.id,
                                payload: val ? { tableId: val } : { clearTable: true },
                              },
                              {
                                onSuccess: () =>
                                  toast.success(
                                    val
                                      ? "Mesa asignada y marcada como Reservada."
                                      : "Mesa liberada de la reservación.",
                                  ),
                              },
                            );
                          }}
                          className="h-8 rounded-lg border border-input bg-background px-2 text-xs"
                        >
                          <option value="">Sin mesa</option>
                          {assignableTables.map((t) => (
                            <option key={t.id} value={t.id}>
                              Mesa {t.number} ({t.capacity}p)
                            </option>
                          ))}
                        </select>

                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleNotifyWhatsApp(entry)}
                          className="h-8 gap-1 border-emerald-500/40 text-xs text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400"
                        >
                          <MessageCircleIcon className="size-3.5" />
                          Tu mesa está lista
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="brand"
                          onClick={() =>
                            updateMutation.mutate(
                              { id: entry.id, payload: { status: "SEATED" } },
                              { onSuccess: () => toast.success(`${entry.customerName} sentado en mesa.`) },
                            )
                          }
                          className="h-8 gap-1 text-xs"
                        >
                          <CheckIcon className="size-3.5" />
                          Sentar
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            updateMutation.mutate(
                              { id: entry.id, payload: { status: "CANCELED" } },
                              { onSuccess: () => toast.info("Reservación cancelada.") },
                            )
                          }
                          className="h-8 text-xs text-muted-foreground hover:text-destructive"
                        >
                          Cancelar
                        </Button>
                      </>
                    )}
                    {!isActive && (
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`Eliminar registro de ${entry.customerName}`}
                        onClick={() => deleteMutation.mutate(entry.id)}
                      >
                        <Trash2Icon className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
