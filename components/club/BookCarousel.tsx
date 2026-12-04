"use client";
import Link from "next/link";
import { BookCard } from "@/components/ui/BookCard";
import { IconChevronRight } from "@/components/ui/icons";
import { bookCarousel, type CarouselModule } from "@/lib/domain/home";
import type { ModuleStatus } from "@/lib/domain/types";
import { formatDay, formatTime } from "@/lib/format";
import { useNow, useToday } from "@/lib/hooks/useServices";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";

/** Statuslinja under et kort: «fra 19:00», «4 ledige», «tor 10:00», «3 plasser», «til hull 9». */
export function cardStatus(m: CarouselModule | "ballmaskin", status: ModuleStatus | undefined, now: number | undefined, t: Dictionary): string {
  const s = t.home.status;
  if (m === "butikk") return s.cafe;
  if (!status || now === undefined) return t.modules[m].sub;
  switch (status.kind) {
    case "freeFrom":
      return fmt(s.freeFrom, { time: formatTime(status.at) });
    case "freeCount":
      return fmt(s.freeCount, { n: status.count });
    case "nextSlot":
      return fmt(s.nextSlot, { day: formatDay(status.at, now, t.common).toLocaleLowerCase("nb-NO"), time: formatTime(status.at) });
    case "balance":
      return fmt(s.balance, { nok: status.nok });
    case "seatsLeft":
      return fmt(s.seatsLeft, { n: status.count });
    case "freeNow":
      return s.freeNow;
  }
}

/**
 * «Book» med «Se alt», og kortene i en vannrett karusell som går helt ut til høyre kant. To kort vises helt og det
 * tredje er kuttet på skjermkanten – hintet om at man kan sveipe. Bredde: (skjerm − 36 px) / 2,5, maks 180 px.
 */
export function BookCarousel() {
  const club = useClub();
  const t = useT();
  const today = useToday(club.slug);
  const now = useNow();
  const cards = bookCarousel(club);
  if (cards.length === 0) return null;

  return (
    <section aria-labelledby="book-karusell" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 id="book-karusell" className="text-[18px] font-extrabold tight">{t.home.book.title}</h2>
        <Link href={`/${club.slug}/book`} className="-my-3 inline-flex h-11 items-center gap-0.5 text-[14px] font-semibold text-accent">
          {t.home.book.seeAll}
          <IconChevronRight size={16} />
        </Link>
      </div>
      <ul className="no-scrollbar -mr-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto">
        {cards.map((m) => {
          const { href, external } = moduleHref(club, m);
          return (
            <li key={m} className="shrink-0 snap-start">
              <BookCard
                href={href}
                external={external}
                image={club.images[m]}
                icon={MODULE_ICON[m]}
                title={t.home.cards[m]}
                status={cardStatus(m, today?.modules[m], now, t)}
                className="w-[min(180px,calc((100cqw-36px)/2.5))]"
              />
            </li>
          );
        })}
        <li aria-hidden className="w-1.5 shrink-0" />
      </ul>
    </section>
  );
}
