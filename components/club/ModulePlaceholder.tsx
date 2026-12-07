"use client";
import type { ModuleId } from "@/lib/domain/types";
import { useT } from "@/lib/i18n/useT";
import { ComingSoon } from "./ComingSoon";
import { useClub } from "./ClubContext";
import { PageHeader } from "./PageHeader";
import { Screen } from "./Screen";

/** En modul som kommer i en senere fase: modulens bilde bak toppen, tittel og «Kommer snart». */
export function ModulePlaceholder({ module, phase }: { module: ModuleId; phase: number }) {
  const t = useT();
  const club = useClub();
  const imageKey = module === "feilmelding" ? "hero" : module;
  return (
    <Screen image={club.images[imageKey] ?? club.images.hero}>
      <PageHeader title={t.modules[module].title} sub={t.modules[module].sub} />
      <ComingSoon phase={phase} />
    </Screen>
  );
}
