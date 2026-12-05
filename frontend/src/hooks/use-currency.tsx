"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { CurrencyCode } from "@/lib/types";

const CurrencyContext = createContext<CurrencyCode>("MXN");

export function CurrencyProvider({
  currency,
  children,
}: {
  currency?: CurrencyCode | null;
  children: ReactNode;
}) {
  return (
    <CurrencyContext.Provider value={currency ?? "MXN"}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyCode {
  return useContext(CurrencyContext);
}
