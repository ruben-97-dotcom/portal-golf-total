import { RegretPage } from "@/components/live/RegretPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Angrerett og angreskjema for pakkene i butikken. */
export default function Page() {
  return <RegretPage />;
}
