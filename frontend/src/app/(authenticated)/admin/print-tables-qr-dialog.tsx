"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  QrCodeIcon,
  PrinterIcon,
  XIcon,
  SparklesIcon,
  LayersIcon,
  SmartphoneIcon,
  TagIcon,
  WifiIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { resolveIdentity, identityStyle, monogramOf, hueToHex } from "@/lib/tenant-theme";
import type { TableResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

interface PrintTablesQrDialogProps {
  tables: TableResponse[];
}

interface TableQrData {
  tableNumber: number;
  capacity: number;
  qrDataUrl: string;
  url: string;
}

export type StandeeFormat = "acrylic" | "tent" | "sticker";

export function PrintTablesQrDialog({ tables }: PrintTablesQrDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [format, setFormat] = useState<StandeeFormat>("acrylic");
  const [useBrandColor, setUseBrandColor] = useState(false);
  const [qrList, setQrList] = useState<TableQrData[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const { user } = useSession();

  const identity = resolveIdentity(user);
  const slug = user?.slug ?? "menu";
  const restaurantName = user?.restaurantName ?? "RestoHub";

  useEffect(() => {
    if (!isOpen) return;

    let active = true;
    async function generateQrs() {
      setIsGenerating(true);
      const origin = typeof window !== "undefined" ? window.location.origin : "https://restohub.azurewebsites.net";
      const activeTables = tables.filter((t) => t.active).sort((a, b) => a.number - b.number);

      const qrColor = useBrandColor ? hueToHex(identity.hue) : "#0f172a";

      const generated: TableQrData[] = [];
      for (const table of activeTables) {
        const tableUrl = `${origin}/m/${slug}/${table.number}`;
        try {
          const dataUrl = await QRCode.toDataURL(tableUrl, {
            width: 320,
            margin: 1.5,
            color: {
              dark: qrColor,
              light: "#ffffff",
            },
          });
          generated.push({
            tableNumber: table.number,
            capacity: table.capacity,
            qrDataUrl: dataUrl,
            url: tableUrl,
          });
        } catch {
          // Si falla, se omite
        }
      }

      if (active) {
        setQrList(generated);
        setIsGenerating(false);
      }
    }

    generateQrs();
    return () => {
      active = false;
    };
  }, [isOpen, tables, slug, useBrandColor, identity.hue]);

  function handlePrint() {
    window.print();
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-1.5 border-brand/30 text-brand hover:border-brand hover:bg-brand/10 active:scale-95 transition-all"
      >
        <QrCodeIcon className="w-4 h-4 text-brand" />
        Imprimir QR de Mesas
      </Button>

      {isOpen && (
        <div
          data-tenant-theme="dark"
          className="fixed inset-0 z-50 bg-neutral-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          style={identityStyle(identity)}
        >
          {/* ESTILOS DE IMPRESIÓN PARA HOJA SEGÚN FORMATO */}
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #tables-qr-printable, #tables-qr-printable * {
                visibility: visible !important;
              }
              #tables-qr-printable {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 8mm !important;
                background: white !important;
                color: black !important;
                display: grid !important;
                grid-template-columns: ${format === "sticker" ? "1fr 1fr 1fr" : "1fr 1fr"} !important;
                gap: 8mm !important;
              }
              .table-qr-card {
                page-break-inside: avoid !important;
                border: 1.5px dashed #94a3b8 !important;
                border-radius: 12px !important;
                padding: 14px !important;
                text-align: center !important;
                background: white !important;
                color: black !important;
                display: flex !important;
                flex-direction: column !important;
                align-items: center !important;
                justify-content: space-between !important;
              }
              .no-print {
                display: none !important;
              }
            }
          `}</style>

          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* CABECERA MODAL */}
            <div className="p-5 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-4 no-print">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-brand uppercase tracking-wider">
                    Material de Mesa
                  </span>
                  <span className="text-neutral-600 text-xs">•</span>
                  <span className="text-xs text-neutral-400">
                    {qrList.length} mesas activas
                  </span>
                </div>
                <h2 className="text-lg font-bold text-neutral-100 flex items-center gap-2 mt-0.5">
                  <QrCodeIcon className="w-5 h-5 text-brand" />
                  Tarjetas QR para Mesas de {restaurantName}
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Imprime y recorta para colocar en acrílicos o carpas de mesa de tu restaurante.
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  onClick={handlePrint}
                  disabled={isGenerating || qrList.length === 0}
                  className="bg-brand hover:bg-brand/90 text-brand-foreground font-bold text-xs shadow-xs"
                >
                  <PrinterIcon className="w-3.5 h-3.5 mr-1.5" />
                  Mandar a Imprimir (A4 / Carta)
                </Button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="w-8 h-8 rounded-full bg-neutral-800 text-neutral-400 hover:text-neutral-100 flex items-center justify-center transition-colors"
                >
                  <XIcon className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* BARRA DE FORMATOS Y OPCIONES */}
            <div className="px-5 py-3 border-b border-neutral-800/80 bg-neutral-900/60 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
              {/* Formato de Tarjeta */}
              <div className="flex items-center gap-2">
                <span className="text-neutral-400 font-medium">Formato:</span>
                <div className="flex bg-neutral-800 rounded-lg p-0.5 border border-neutral-700/60 gap-0.5">
                  <button
                    type="button"
                    onClick={() => setFormat("acrylic")}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors",
                      format === "acrylic"
                        ? "bg-brand text-brand-foreground font-semibold shadow-xs"
                        : "text-neutral-300 hover:text-neutral-100",
                    )}
                  >
                    <SmartphoneIcon className="w-3.5 h-3.5" />
                    Acrílico Vertical (4x6&quot;)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat("tent")}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors",
                      format === "tent"
                        ? "bg-brand text-brand-foreground font-semibold shadow-xs"
                        : "text-neutral-300 hover:text-neutral-100",
                    )}
                  >
                    <LayersIcon className="w-3.5 h-3.5" />
                    Carpa Plegable (Tent)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormat("sticker")}
                    className={cn(
                      "px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors",
                      format === "sticker"
                        ? "bg-brand text-brand-foreground font-semibold shadow-xs"
                        : "text-neutral-300 hover:text-neutral-100",
                    )}
                  >
                    <TagIcon className="w-3.5 h-3.5" />
                    Sticker de Esquina
                  </button>
                </div>
              </div>

              {/* Conmutador QR Color de Marca */}
              <label className="flex items-center gap-2 text-neutral-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useBrandColor}
                  onChange={(e) => setUseBrandColor(e.target.checked)}
                  className="rounded border-neutral-700 bg-neutral-800 text-brand focus:ring-brand size-3.5 cursor-pointer"
                />
                <span>QR en color de marca</span>
              </label>
            </div>

            {/* VISTA PREVIA DE TARJETAS */}
            <div className="flex-1 overflow-y-auto p-6 bg-neutral-950/60">
              {isGenerating ? (
                <div className="text-center py-16 text-neutral-400">
                  <SparklesIcon className="w-8 h-8 mx-auto text-brand animate-spin mb-3" />
                  <p className="text-sm font-semibold">Generando códigos QR de alta resolución...</p>
                </div>
              ) : qrList.length === 0 ? (
                <div className="text-center py-16 text-neutral-500">
                  <p className="text-sm">No hay mesas activas registradas para generar códigos QR.</p>
                </div>
              ) : (
                <div
                  id="tables-qr-printable"
                  className={cn(
                    "grid gap-6",
                    format === "sticker"
                      ? "grid-cols-2 md:grid-cols-3"
                      : "grid-cols-1 md:grid-cols-2",
                  )}
                >
                  {qrList.map((item) => (
                    <div
                      key={item.tableNumber}
                      className={cn(
                        "table-qr-card bg-neutral-900 border-2 border-dashed border-neutral-700/80 rounded-2xl p-6 text-center flex flex-col items-center justify-between shadow-md",
                        format === "tent" && "border-amber-600/60",
                      )}
                    >
                      {/* HEADER TARJETA */}
                      <div className="w-full pb-3 border-b border-neutral-800/80 flex flex-col items-center">
                        {identity.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={identity.logoUrl}
                            alt={restaurantName}
                            className="w-10 h-10 rounded-lg object-contain bg-white border p-0.5 mb-1.5 border-brand/20"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-neutral-950 text-white font-black text-xs flex items-center justify-center mb-1.5">
                            {monogramOf(restaurantName)}
                          </div>
                        )}
                        <span className="text-[10px] tracking-widest uppercase font-extrabold text-neutral-300 block">
                          {restaurantName}
                        </span>
                        {identity.slogan && (
                          <p className="text-[9px] text-neutral-400 italic mt-0.5 max-w-[220px] truncate">
                            &ldquo;{identity.slogan}&rdquo;
                          </p>
                        )}
                        <h3
                          className="text-2xl font-black text-neutral-100 tracking-tight mt-1"
                          style={{ fontFamily: "var(--font-display-family)" }}
                        >
                          MESA {item.tableNumber}
                        </h3>
                        <span className="text-[11px] text-neutral-400">
                          Capacidad: {item.capacity} personas
                        </span>
                      </div>

                      {/* CÓDIGO QR */}
                      <div className="my-3.5 p-3 bg-white rounded-xl shadow-inner border border-neutral-200">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.qrDataUrl}
                          alt={`QR Mesa ${item.tableNumber}`}
                          className={cn(
                            "object-contain",
                            format === "sticker" ? "w-32 h-32" : "w-44 h-44",
                          )}
                        />
                      </div>

                      {/* INSTRUCCIONES COMENSAL */}
                      <div className="w-full pt-3 border-t border-neutral-800/80 space-y-1 text-center">
                        <p className="text-xs font-bold text-neutral-200">
                          📱 Escanea con tu celular para ordenar
                        </p>
                        <p className="text-[10px] text-neutral-400 leading-tight">
                          {format === "tent"
                            ? "1. Escanea · 2. Ordena platillos · 3. Llegan a tu mesa"
                            : "Elige tus platillos y envíalos directo a preparación en cocina."}
                        </p>
                        {user?.wifiSsid && (
                          <div className="mt-1.5 pt-1 border-t border-neutral-800 text-[9px] text-neutral-400 flex items-center justify-center gap-1">
                            <WifiIcon className="w-2.5 h-2.5 text-brand" />
                            <span>Wi-Fi: <strong className="text-neutral-200">{user.wifiSsid}</strong></span>
                            {user.wifiPassword && <span> · Clave: <strong className="text-neutral-200">{user.wifiPassword}</strong></span>}
                          </div>
                        )}
                        <p className="text-[8px] font-mono text-neutral-500 pt-0.5 truncate max-w-[220px] mx-auto">
                          {item.url}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* FOOTER MODAL */}
            <div className="p-4 border-t border-neutral-800 bg-neutral-900 flex items-center justify-between text-xs text-neutral-500 no-print">
              <span>Consejo: Imprime en cartulina opalina de 200g o papel couché para máxima elegancia y durabilidad.</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsOpen(false)}
                className="text-xs border-neutral-700 text-neutral-300"
              >
                Cerrar
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
