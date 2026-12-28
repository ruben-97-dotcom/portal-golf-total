import type { Metadata } from "next";
import { GolfBoxPage } from "@/components/live/GolfBoxLink";

export const metadata: Metadata = { title: "Logg inn i GolfBox", robots: { index: false } };

export default function Page() {
  return <GolfBoxPage />;
}
