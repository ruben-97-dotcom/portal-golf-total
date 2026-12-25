import { InfoPage } from "@/components/live/InfoPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Om klubben: banestatus, kommende turneringer og fakta. Bare klubber som er koblet til portalen. */
export default function Page() {
  return <InfoPage />;
}
