import { notFound } from "next/navigation";
import { SafeGolfPlaceholder } from "@/components/club/SafeGolfPlaceholder";
import { findClub } from "@/config/clubs";
import { paramsWithModule } from "@/lib/requireModule";
import { ForClub } from "@/components/live/ForClub";
import { LiveSafeGolfPage } from "@/components/live/LiveSafeGolfPage";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("safegolf");

/** Bare for SafeGolf-klubber. Hos andre finnes ikke fanen, og adressen gir 404. */
export default async function SafeGolfPage({ params }: { params: Promise<{ klubb: string }> }) {
  const club = findClub((await params).klubb);
  if (!club?.features.safegolf) notFound();
  return <ForClub live={<LiveSafeGolfPage />} preview={<SafeGolfPlaceholder />} />;
}
