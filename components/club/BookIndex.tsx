"use client";
import { useT } from "@/lib/i18n/useT";
import { ModuleTiles, StartTimeRow } from "./ModuleTiles";
import { PageHeader } from "./PageHeader";

export function BookIndex() {
  const t = useT();
  return (
    <>
      <PageHeader title={t.book.title} sub={t.book.intro} />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <ModuleTiles only={["simulator", "golfbil", "protime", "scooter"]} />
        <StartTimeRow />
      </main>
    </>
  );
}
