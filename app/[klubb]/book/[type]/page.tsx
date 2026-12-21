import { notFound } from "next/navigation";
import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { GolfCartPage } from "@/components/club/GolfCartPage";
import { ProtimePage } from "@/components/club/ProtimePage";
import { SimulatorPage } from "@/components/club/SimulatorPage";
import { ForClub } from "@/components/live/ForClub";
import { LiveCartPage, LiveTimePage } from "@/components/live/BookingPages";
import { CLUBS } from "@/config/clubs";

const TYPES = ["simulator", "golfbil", "scooter", "protime"] as const;
type BookType = (typeof TYPES)[number];

export const dynamicParams = false;

export function generateStaticParams() {
  return CLUBS.flatMap((c) => TYPES.filter((t) => c.features.modules[t]).map((type) => ({ klubb: c.slug, type })));
}

/** Simulator, golfbil, scooter og protime går mot portalen hos klubber med `syntriq`; ellers forhåndsvisning med demodata. */
export default async function BookTypePage({ params }: { params: Promise<{ klubb: string; type: string }> }) {
  const { type } = await params;
  if (!(TYPES as readonly string[]).includes(type)) notFound();
  if (type === "simulator") return <ForClub live={<LiveTimePage kind="simulator" />} preview={<SimulatorPage />} />;
  if (type === "golfbil") return <ForClub live={<LiveCartPage />} preview={<GolfCartPage />} />;
  if (type === "scooter") return <GolfCartPage kind="scooter" />;
  if (type === "protime") return <ForClub live={<LiveTimePage kind="protime" />} preview={<ProtimePage />} />;
  return <ModulePlaceholder module={type as BookType} phase={2} />;
}
