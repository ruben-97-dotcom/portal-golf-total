"use client";
import { ActionLink } from "@/components/ui/ActionLink";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { homeCarousel } from "@/lib/domain/home";
import type { ModuleId, ModuleStatus } from "@/lib/domain/types";
import { formatDay, formatTime } from "@/lib/format";
import { useNow, useToday } from "@/lib/hooks/useServices";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";

/** Statuslinja under et kort: «fra 19:00», «4 ledige», «tor 10:00», «3 plasser», «til hull 9», «GolfBox ↗». */
export function cardStatus(m: ModuleId, status: ModuleStatus | undefined, now: number | undefined, t: Dictionary): string {
  const s = t.home.status;
  if (m === "butikk") return s.cafe;
  if (m === "startid") return s.golfbox;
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
 * «Book» med «Se alt →», og glasskort (140 px, bilde 126 × 80) i en vannrett karusell som går helt ut til høyre
 * kant: to kort vises helt og det tredje halvveis – hintet om at man kan sveipe.
 */
export function BookCarousel() {
  const club = useClub();
  const t = useT();
  const today = useToday(club.slug);
  const now = useNow();
  const cards = homeCarousel(club);
  if (cards.length === 0) return null;

  return (
    <section aria-labelledby="book-karusell" className="flex flex-col gap-2.5">
      <SectionHeader id="book-karusell" title={t.home.book.title} size={19} href={`/${club.slug}/book`} linkLabel={t.home.book.seeAll} arrow />
      <ul className="no-scrollbar -mt-1 -mr-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto">
        {cards.map((m) => {
          const { href, external } = moduleHref(club, m);
          const title = m === "startid" ? t.home.cards.startid : t.home.cards[m];
          return (
            <li key={m} className="shrink-0 snap-start">
              <ActionLink
                href={href}
                external={external}
                className="glass flex w-[140px] flex-col gap-1.5 rounded-[22px] p-1.5 transition active:scale-[0.98]"
              >
                <ClubPhoto src={club.images[m]} icon={MODULE_ICON[m]} className="block h-20 w-full rounded-[16px]" iconSize={26} />
                <span className="flex flex-col px-1.5 pb-1">
                  <span className="truncate text-[15px] leading-tight font-semibold">{title}</span>
                  <span className="truncate text-[12px] text-white/80">{cardStatus(m, today?.modules[m], now, t)}</span>
                </span>
              </ActionLink>
            </li>
          );
        })}
        <li aria-hidden className="w-1.5 shrink-0" />
      </ul>
    </section>
  );
}
