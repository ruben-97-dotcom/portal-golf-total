import { Suspense } from "react";
import { TournamentSignupPage } from "@/components/live/TournamentSignupPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** En turnering, med påmelding (`?id=`). Bare klubber som er koblet til portalen. */
export default function Page() {
  return (
    <Suspense>
      <TournamentSignupPage />
    </Suspense>
  );
}
