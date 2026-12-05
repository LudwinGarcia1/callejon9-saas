"use client";

import { useCurrency } from "@/hooks/use-currency";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

interface MoneyProps {
  amount: number;
  currency?: string | null;
  className?: string;
}

/**
 * Muestra un monto en la moneda configurada del restaurante (MXN, USD, COP o EUR).
 * El numero que llega del backend es un `BigDecimal` serializado como numero JSON;
 * este componente solo lo formatea, nunca opera aritmeticamente sobre el.
 *
 * Siempre en cifras tabulares: una columna de montos tiene que alinearse sola.
 */
export function Money({ amount, currency, className }: MoneyProps) {
  const activeCurrency = useCurrency();
  return (
    <span className={cn("tabular-nums", className)}>
      {formatCurrency(amount, currency ?? activeCurrency)}
    </span>
  );
}
