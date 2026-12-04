import { notFound } from "next/navigation";
import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { CLUBS } from "@/config/clubs";

const TYPES = ["simulator", "golfbil", "scooter", "protime"] as const;
type BookType = (typeof TYPES)[number];

export const dynamicParams = false;

export function generateStaticParams() {
  return CLUBS.flatMap((c) => TYPES.filter((t) => c.features.modules[t]).map((type) => ({ klubb: c.slug, type })));
}

export default async function BookTypePage({ params }: { params: Promise<{ klubb: string; type: string }> }) {
  const { type } = await params;
  if (!(TYPES as readonly string[]).includes(type)) notFound();
  return <ModulePlaceholder module={type as BookType} phase={2} />;
}
