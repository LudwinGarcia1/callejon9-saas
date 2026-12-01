import type { Metadata } from "next";
import { MicrositeView, type PublicMicrositeCatalog } from "./microsite-view";

interface PageProps {
  params: Promise<{ slug: string }>;
}

async function fetchPublicCatalog(slug: string): Promise<PublicMicrositeCatalog | null> {
  try {
    const backendUrl =
      process.env.BACKEND_INTERNAL_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://localhost:8080";
    const res = await fetch(`${backendUrl}/api/v1/public/${encodeURIComponent(slug)}/catalog`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicMicrositeCatalog;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const catalog = await fetchPublicCatalog(slug);
  const name = catalog?.restaurantName || slug.replace(/-/g, " ");
  const description =
    catalog?.slogan ||
    catalog?.storyText?.slice(0, 155) ||
    `Explora la carta digital, horarios y ubicación de ${name}.`;

  return {
    title: `${name} · Menú Digital`,
    description,
    openGraph: {
      title: `${name} · Menú Digital`,
      description,
      images: catalog?.bannerUrl && catalog.bannerUrl.startsWith("http") ? [catalog.bannerUrl] : undefined,
    },
  };
}

export default async function DinerRestaurantPage({ params }: PageProps) {
  const { slug } = await params;
  const initialCatalog = await fetchPublicCatalog(slug);

  return <MicrositeView slug={slug} initialCatalog={initialCatalog} />;
}
