import { RangePage } from "@/components/club/RangePage";
import { paramsWithModule, requireModule } from "@/lib/requireModule";
import { ForClub } from "@/components/live/ForClub";
import { LiveBallsPage } from "@/components/live/BookingPages";

export const dynamicParams = false;
export const generateStaticParams = () => paramsWithModule("ballmaskin");

/** Rangeballer (forhåndsvisning med demodata; ballmaskinen og kreditter kommer i fase 4). */
export default async function Page({ params }: { params: Promise<{ klubb: string }> }) {
  await requireModule(params, "ballmaskin");
  return <ForClub live={<LiveBallsPage />} preview={<RangePage />} />;
}
