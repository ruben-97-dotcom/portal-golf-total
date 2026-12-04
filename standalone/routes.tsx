/**
 * Rutene i den statiske demosiden. Speiler app/ (samme komponenter), men uten Next sin ruter.
 */
import type { ReactNode } from "react";
import { BookIndex } from "@/components/club/BookIndex";
import { ClubHome } from "@/components/club/ClubHome";
import { ClubShell } from "@/components/club/ClubShell";
import { MePage } from "@/components/club/MePage";
import { ModulePlaceholder } from "@/components/club/ModulePlaceholder";
import { SafeGolfPlaceholder } from "@/components/club/SafeGolfPlaceholder";
import { ClubPicker } from "@/components/picker/ClubPicker";
import { findClub } from "@/config/clubs";
import type { ModuleId } from "@/lib/domain/types";

const PAGES: Record<string, { module: ModuleId; phase: number }> = {
  butikk: { module: "butikk", phase: 3 },
  baller: { module: "ballmaskin", phase: 4 },
  kurs: { module: "kurs", phase: 5 },
  "meld-fra": { module: "feilmelding", phase: 6 },
};
const BOOK_TYPES = ["simulator", "golfbil", "scooter", "protime"] as const;

export function resolveRoute(path: string): ReactNode {
  const [slug, section, sub] = path.split("/").filter(Boolean);
  if (!slug) return <ClubPicker />;
  const club = findClub(slug);
  if (!club) return <ClubPicker />;

  let page: ReactNode = <ClubHome />;
  if (section === "book") {
    const type = BOOK_TYPES.find((t) => t === sub && club.features.modules[t]);
    page = type ? <ModulePlaceholder module={type} phase={2} /> : <BookIndex />;
  } else if (section === "meg") {
    page = <MePage />;
  } else if (section === "safegolf" && club.features.safegolf) {
    page = <SafeGolfPlaceholder />;
  } else if (section && PAGES[section] && club.features.modules[PAGES[section].module]) {
    page = <ModulePlaceholder module={PAGES[section].module} phase={PAGES[section].phase} />;
  }
  return <ClubShell club={club}>{page}</ClubShell>;
}
