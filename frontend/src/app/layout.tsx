import type { Metadata } from "next";
import {
  Geist,
  Geist_Mono,
  Instrument_Serif,
  Space_Grotesk,
} from "next/font/google";
import { headers } from "next/headers";

import "./globals.css";

import { Toaster } from "@/components/ui/sonner";
import { PwaRegister } from "@/components/pwa/pwa-register";
import { PATHNAME_HEADER } from "@/lib/request-headers";
import { Providers } from "./providers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "RestoHub",
  description: "Plataforma para operar restaurantes: mesas, pedidos, cocina, caja, inventario y reportes.",
  manifest: "/manifest.json",
  icons: {
    icon: "/brand/restohub-logo-160.png",
    apple: "/brand/restohub-logo-320.png",
  },
};

function isDarkRoute(pathname: string): boolean {
  return pathname.startsWith("/kitchen");
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = (await headers()).get(PATHNAME_HEADER) ?? "";

  return (
    // Las variables de fuente van en <html>, no en <body>: `globals.css`
    // declara `--font-display-family` sobre `:root` a partir de ellas, y una
    // custom property solo puede resolver otra que exista en el mismo elemento.
    // suppressHydrationWarning solo cubre los atributos de <html>: el layout
    // autenticado le pone la clase `dark` en el cliente, y extensiones como
    // Dark Reader le agregan sus propios atributos antes de que React hidrate.
    <html
      lang="es"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${
        instrumentSerif.variable
      } ${spaceGrotesk.variable}${
        isDarkRoute(pathname) ? " dark" : ""
      }`}
    >
      <body className="antialiased">
        <Providers>{children}</Providers>
        <Toaster />
        <PwaRegister />
      </body>
    </html>
  );
}
