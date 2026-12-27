import type { Metadata } from "next";
import { CheckInScreenPage } from "@/components/bonus/CheckInScreenPage";

export const metadata: Metadata = { title: "Clubkey · Innsjekk" };

/** Skjermen i klubbhuset med QR-koden for innsjekk (www.clubkey.no/innsjekk). Bare web: den hører ikke hjemme i medlemsappen. */
export default function Page() {
  return <CheckInScreenPage />;
}
