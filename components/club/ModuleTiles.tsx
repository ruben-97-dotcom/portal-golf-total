"use client";
import { homeStats, homeTiles, type HomeStat } from "@/lib/domain/home";
import type { ModuleStatus, TodaySummary } from "@/lib/domain/types";
import { formatDay, formatTime } from "@/lib/format";
import { useAuth, useNow, useToday } from "@/lib/hooks/useServices";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { IconArrowUpRight } from "@/components/ui/icons";
import { ImageTile } from "@/components/ui/ImageTile";
import { RowCard } from "@/components/ui/RowCard";
import { StatBox } from "@/components/ui/StatBox";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";

/** Modulene som kan vises som bildefliser med eget navn og statuslinje. */
export const TILE_MODULES = ["simulator", "golfbil", "protime", "ballmaskin", "kurs", "scooter"] as const;
export type TileModule = (typeof TILE_MODULES)[number];

function statusText(status: ModuleStatus | undefined, fallback: string, now: number | undefined, t: Dictionary): string {
  if (!status || now === undefined) return fallback;
  const s = t.home.status;
  switch (status.kind) {
    case "freeFrom":
      return fmt(s.freeFrom, { time: formatTime(status.at) });
    case "freeCount":
      return fmt(s.freeCount, { n: status.count });
    case "nextSlot":
      return fmt(s.nextSlot, { day: formatDay(status.at, now, t.common), time: formatTime(status.at) });
    case "balance":
      return fmt(s.balance, { nok: status.nok });
    case "seatsLeft":
      return fmt(s.seatsLeft, { n: status.count });
    case "freeNow":
      return s.freeNow;
  }
}

/** Fliser i to kolonner for modulene klubben har slått på (Book-siden). Simulatoren går over hele bredden. */
export function ModuleTiles({ only }: { only: readonly TileModule[] }) {
  const club = useClub();
  const t = useT();
  const today: TodaySummary | undefined = useToday(club.slug);
  const now = useNow();
  const modules = only.filter((m) => club.features.modules[m]);
  if (modules.length === 0) return null;
  const halves = modules.filter((m) => m !== "simulator");
  const lone = halves.length % 2 === 1 ? halves[halves.length - 1] : null;

  return (
    <ul className="grid grid-cols-2 gap-2.5">
      {modules.map((m) => {
        const { href, external } = moduleHref(club, m);
        const wide = m === "simulator" || m === lone;
        return (
          <li key={m} className={wide ? "col-span-2" : undefined}>
            <ImageTile
              href={href}
              external={external}
              image={club.images[m]}
              icon={MODULE_ICON[m]}
              title={t.home.tiles[m]}
              status={statusText(today?.modules[m], t.home.tileFallback[m], now, t)}
              height={m === "simulator" ? 180 : 150}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** «Book og kjøp» på forsiden: simulator, golfbil + protime, range + kurs, og «Bestill til hull 9». */
export function HomeTiles() {
  const club = useClub();
  const t = useT();
  const today = useToday(club.slug);
  const now = useNow();
  const slots = homeTiles(club);
  if (slots.length === 0) return null;

  return (
    <section aria-labelledby="book-og-kjop" className="space-y-3">
      <h2 id="book-og-kjop" className="px-1 text-[20px] font-bold tight">{t.home.bookAndBuy}</h2>
      <ul className="grid grid-cols-2 gap-2.5">
        {slots.map(({ module: m, wide }) => {
          const { href, external } = moduleHref(club, m);
          const shop = m === "butikk";
          return (
            <li key={m} className={wide ? "col-span-2" : undefined}>
              <ImageTile
                href={href}
                external={external}
                image={club.images[m]}
                icon={MODULE_ICON[m]}
                title={shop ? t.home.order.title : t.home.tiles[m]}
                status={shop ? t.home.order.sub : statusText(today?.modules[m], t.home.tileFallback[m], now, t)}
                height={m === "simulator" ? 180 : 150}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Tre tallbokser i én rad. Utlogget og innlogget viser ulike tall (lib/domain/home.ts). */
export function HomeStats() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const today = useToday(club.slug);

  if (today === undefined || session === undefined) return <div className="h-[82px] animate-pulse rounded-[18px] bg-surface" aria-busy />;
  const stats = homeStats(club, today, session !== null);
  if (stats.length === 0) return null;

  const value = (s: HomeStat): string => {
    switch (s.status.kind) {
      case "freeFrom":
        return formatTime(s.status.at);
      case "freeCount":
      case "seatsLeft":
        return String(s.status.count);
      case "balance":
        return String(s.status.nok);
      default:
        return "";
    }
  };

  return (
    <section aria-label={t.home.stats.label} className="grid grid-cols-3 gap-2.5">
      {stats.map((s) => (
        <StatBox key={s.id} value={value(s)} label={t.home.stats[s.id]} />
      ))}
    </section>
  );
}

/** «Book startid i GolfBox» – åpner GolfBox. Vises bare når klubben har startid-modulen. */
export function StartTimeRow() {
  const club = useClub();
  const t = useT();
  if (!club.features.modules.startid) return null;
  const { href, external } = moduleHref(club, "startid");
  return (
    <RowCard href={href} external={external} icon={MODULE_ICON.startid} title={t.home.startTime.title} trailing={<IconArrowUpRight size={20} />} />
  );
}
