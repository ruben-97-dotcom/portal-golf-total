import { BonusPage } from "@/components/bonus/BonusPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** Klubbonus: velkomst, måned og sesong, og premiene. Hit fører også QR-koden på skjermen i klubbhuset. Bare klubber som er koblet til portalen. */
export default function Page() {
  return <BonusPage />;
}
