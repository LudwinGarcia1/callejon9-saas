import { RestaurantTablesView } from "./restaurant-tables-view";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function DinerRestaurantPage({ params }: PageProps) {
  const { slug } = await params;
  return <RestaurantTablesView slug={slug} />;
}
