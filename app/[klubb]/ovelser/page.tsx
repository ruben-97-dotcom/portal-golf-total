import { TrainingPage } from "@/components/live/TrainingPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Øvelsene og svingvideoene proen har delt. Bare klubber som er koblet til portalen. */
export default function Page() {
  return <TrainingPage />;
}
