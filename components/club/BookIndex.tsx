"use client";
import { useT } from "@/lib/i18n/useT";
import { ModuleGrid } from "./ModuleGrid";
import { PageHeader } from "./PageHeader";

export function BookIndex() {
  const t = useT();
  return (
    <>
      <PageHeader title={t.book.title} sub={t.book.intro} />
      <main className="mx-auto max-w-xl px-4 py-6">
        <ModuleGrid only={["simulator", "golfbil", "scooter", "protime", "startid"]} />
      </main>
    </>
  );
}
