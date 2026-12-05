"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { PrinterIcon, StarIcon, WifiIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { formatCurrency, formatShortTime, getCurrencyConfig } from "@/lib/format";
import { resolveIdentity } from "@/lib/tenant-theme";
import type { TicketResponse } from "@/lib/types";
import { PAYMENT_METHOD_LABELS } from "@/lib/types";

interface ThermalReceiptProps {
  ticket: TicketResponse;
  isOpen: boolean;
  onClose: () => void;
}

export function ThermalReceiptDialog({ ticket, isOpen, onClose }: ThermalReceiptProps) {
  const { user } = useSession();
  const identity = resolveIdentity(user);
  const restaurantName = user?.restaurantName || "RestoHub";
  const currencyConfig = getCurrencyConfig(user?.currencyCode);
  const reviewsUrl = user?.googleReviewsUrl?.trim() || null;
  const [reviewsQrDataUrl, setReviewsQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !reviewsUrl) {
      setReviewsQrDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(reviewsUrl, {
      width: 148,
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" },
    })
      .then((dataUrl) => {
        if (active) setReviewsQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setReviewsQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [isOpen, reviewsUrl]);

  if (!isOpen) return null;

  function handlePrint() {
    window.print();
  }

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      {/* Estilos estrictos para impresion termica de 80mm */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #thermal-receipt-printable, #thermal-receipt-printable * {
            visibility: visible !important;
          }
          #thermal-receipt-printable {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 80mm !important;
            margin: 0 !important;
            padding: 4mm !important;
            background: white !important;
            color: black !important;
            font-family: 'Courier New', Courier, monospace !important;
            font-size: 11pt !important;
            line-height: 1.25 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-sm w-full max-h-[92vh] overflow-y-auto p-5 shadow-2xl flex flex-col gap-4">
        <div className="flex items-center justify-between no-print">
          <div className="flex items-center gap-2 text-neutral-100 font-bold text-sm">
            <PrinterIcon className="w-4 h-4 text-amber-400" />
            Vista Previa de Ticket Térmico (80mm)
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar vista previa"
            className="w-7 h-7 rounded-full bg-neutral-800 text-neutral-400 hover:text-neutral-100 flex items-center justify-center"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>

        {/* TICKET PAPEL 80MM */}
        <div
          id="thermal-receipt-printable"
          className="bg-neutral-50 text-neutral-900 font-mono text-[11px] p-5 rounded-lg border border-neutral-300 shadow-inner space-y-2 select-text"
        >
          <div className="text-center space-y-0.5 border-b border-dashed border-neutral-400 pb-2">
            {identity.logoUrl && (
              <div className="flex justify-center mb-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={identity.logoUrl}
                  alt={restaurantName}
                  className="max-h-12 max-w-[140px] object-contain filter grayscale contrast-200"
                />
              </div>
            )}
            <p className="font-extrabold text-[13px] tracking-wider uppercase">{restaurantName}</p>
            {identity.slogan && (
              <p className="text-[9px] italic text-neutral-600">&ldquo;{identity.slogan}&rdquo;</p>
            )}
            {user?.taxId && (
              <p className="text-[9px] text-neutral-700 font-bold">RFC: {user.taxId}</p>
            )}
            <p className="text-[10px] text-neutral-600">Comprobante de Consumo</p>
            <p className="text-[10px]">Folio: <strong>{ticket.folio}</strong></p>
            <p className="text-[10px] text-neutral-500">{formatShortTime(ticket.closedAt)}</p>
          </div>

          <div className="border-b border-dashed border-neutral-400 py-2 space-y-1">
            <div className="flex justify-between font-bold text-[10px] uppercase border-b border-neutral-300 pb-1">
              <span>Cant. / Descrip.</span>
              <span>Importe</span>
            </div>

            {ticket.items && ticket.items.length > 0 ? (
              ticket.items.map((it, idx) => (
                <div key={idx} className="flex justify-between text-[10px]">
                  <span className="truncate pr-2">{it.quantity}x {it.productName}</span>
                  <span className="font-bold whitespace-nowrap">
                    {formatCurrency(it.unitPrice * it.quantity, currencyConfig.code)}
                  </span>
                </div>
              ))
            ) : (
              <div className="flex justify-between text-[10px]">
                <span>Consumo de alimentos y bebidas</span>
                <span className="font-bold">
                  {formatCurrency(ticket.subtotal, currencyConfig.code)}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1 text-[10px] border-b border-dashed border-neutral-400 pb-2">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span>{formatCurrency(ticket.subtotal, currencyConfig.code)}</span>
            </div>
            {ticket.tip > 0 && (
              <div className="flex justify-between">
                <span>Propina ({ticket.tipPercent}%):</span>
                <span>{formatCurrency(ticket.tip, currencyConfig.code)}</span>
              </div>
            )}
            <div className="flex justify-between font-extrabold text-[13px] pt-1 border-t border-neutral-400">
              <span>TOTAL:</span>
              <span>
                {formatCurrency(ticket.total, currencyConfig.code)} {currencyConfig.code}
              </span>
            </div>
          </div>

          <div className="space-y-0.5 text-[10px] border-b border-dashed border-neutral-400 pb-2">
            <p className="font-bold text-[9px] uppercase text-neutral-600">Forma de Pago:</p>
            {ticket.payments?.map((p, i) => (
              <div key={i} className="flex justify-between">
                <span>{PAYMENT_METHOD_LABELS[p.method]}:</span>
                <span>{formatCurrency(p.amount, currencyConfig.code)}</span>
              </div>
            ))}
            {(ticket.change ?? 0) > 0 && (
              <div className="flex justify-between font-bold text-neutral-800">
                <span>Cambio entregado:</span>
                <span>{formatCurrency(ticket.change ?? 0, currencyConfig.code)}</span>
              </div>
            )}
          </div>

          {user?.wifiSsid && (
            <div className="text-center text-[9px] border-b border-dashed border-neutral-400 py-1.5 text-neutral-700">
              <p className="font-bold flex items-center justify-center gap-1">
                <WifiIcon className="w-2.5 h-2.5" />
                WI-FI CLIENTES
              </p>
              <p>Red: <strong className="text-neutral-900">{user.wifiSsid}</strong></p>
              {user.wifiPassword && (
                <p>Clave: <strong className="text-neutral-900">{user.wifiPassword}</strong></p>
              )}
            </div>
          )}

          {reviewsUrl && (
            <div
              data-testid="thermal-google-reviews-qr"
              className="text-center text-[9px] border-b border-dashed border-neutral-400 py-2 space-y-1 text-neutral-800"
            >
              <p className="font-extrabold uppercase flex items-center justify-center gap-1 text-[10px]">
                <StarIcon className="w-2.5 h-2.5 fill-current" />
                ¡CALIFÍCANOS EN GOOGLE!
              </p>
              <p className="text-neutral-600">Escanea y cuéntanos tu experiencia</p>
              {reviewsQrDataUrl && (
                <div className="flex justify-center pt-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={reviewsQrDataUrl}
                    alt="Código QR para calificar en Google"
                    className="w-28 h-28 border border-neutral-300 bg-white p-1"
                  />
                </div>
              )}
            </div>
          )}

          <div className="text-center pt-2 text-[9px] text-neutral-600 space-y-0.5">
            <p className="font-bold uppercase">
              {user?.ticketFooterMessage || "¡GRACIAS POR SU PREFERENCIA!"}
            </p>
            <p>Sistema RestoHub POS</p>
          </div>
        </div>

        <div className="flex gap-2 no-print pt-2">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1 text-xs border-neutral-700 text-neutral-300"
          >
            Cerrar
          </Button>
          <Button
            onClick={handlePrint}
            className="flex-1 text-xs bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold"
          >
            <PrinterIcon className="w-3.5 h-3.5 mr-1.5" />
            Imprimir (80mm)
          </Button>
        </div>
      </div>
    </div>
  );
}
