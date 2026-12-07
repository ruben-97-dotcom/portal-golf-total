import { notFound } from "next/navigation";
import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { SimulatorPage } from "@/components/club/SimulatorPage";
import { CLUBS } from "@/config/clubs";

const TYPES = ["simulator", "golfbil", "scooter", "protime"] as const;
type BookType = (typeof TYPES)[number];

export const dynamicParams = false;

export function generateStaticParams() {
  return CLUBS.flatMap((c) => TYPES.filter((t) => c.features.modules[t]).map((type) => ({ klubb: c.slug, type })));
}

/** Simulatoren er en forhåndsvisning med demodata (fase 2 bygger bookingmotoren); resten kommer i fase 2. */
export default async function BookTypePage({ params }: { params: Promise<{ klubb: string; type: string }> }) {
  const { type } = await params;
  if (!(TYPES as readonly string[]).includes(type)) notFound();
  if (type === "simulator") return <SimulatorPage />;
  return <ModulePlaceholder module={type as BookType} phase={2} />;
}
