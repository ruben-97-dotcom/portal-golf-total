import { Suspense } from "react";
import { AiTrainerPage } from "@/components/aitrainer/AiTrainerPage";
import { CLUBS } from "@/config/clubs";

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.filter((c) => c.syntriq).map((c) => ({ klubb: c.slug }));

/** AI-treneren. Bare klubber som er koblet til portalen. */
export default function Page() {
  return <Suspense><AiTrainerPage /></Suspense>;
}
