import { Suspense } from "react";
import { TrackmanPage } from "@/components/live/TrackmanPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq?.safegolfApp).map((c) => ({ klubb: c.slug }));

/** Hvor langt man slår, til slagsimuleringen i SafeGolf. Bare klubber som har SafeGolf-appen koblet til. */
export default function Page() {
  return (
    <Suspense>
      <TrackmanPage />
    </Suspense>
  );
}
