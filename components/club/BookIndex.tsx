"use client";
import { BookCard } from "@/components/ui/BookCard";
import { useNow, useToday } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";
import { cardStatus } from "./BookCarousel";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";
import { PageHeader } from "./PageHeader";
import { StartTimeRow } from "./StartTimeRow";

const BOOKABLE = ["simulator", "golfbil", "protime", "scooter"] as const;

/** Book: alt som kan bookes, som kort i to kolonner, og startid i GolfBox. */
export function BookIndex() {
  const club = useClub();
  const t = useT();
  const today = useToday(club.slug);
  const now = useNow();
  const modules = BOOKABLE.filter((m) => club.features.modules[m]);

  return (
    <>
      <PageHeader title={t.book.title} sub={t.book.intro} />
      <main className="mx-auto max-w-xl space-y-5 px-4 py-5">
        {modules.length > 0 && (
          <ul className="grid grid-cols-2 gap-x-2.5 gap-y-4">
            {modules.map((m) => {
              const { href, external } = moduleHref(club, m);
              return (
                <li key={m}>
                  <BookCard
                    href={href}
                    external={external}
                    image={club.images[m]}
                    icon={MODULE_ICON[m]}
                    title={t.home.cards[m]}
                    status={cardStatus(m, today?.modules[m], now, t)}
                    imageHeight={132}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <StartTimeRow />
      </main>
    </>
  );
}
