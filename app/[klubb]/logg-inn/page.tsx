import { LoginPage } from "@/components/live/LoginPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Logg inn med Apple eller Google, og velg klubbene man er medlem i. Bare klubber som er koblet til portalen. */
export default function Page() {
  return <LoginPage />;
}
