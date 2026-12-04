"use client";
import type { ModuleId, ModuleStatus, TodaySummary } from "@/lib/domain/types";
import { formatDay, formatTime } from "@/lib/format";
import { useNow, useToday } from "@/lib/hooks/useServices";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { IconArrowUpRight } from "@/components/ui/icons";
import { ImageTile } from "@/components/ui/ImageTile";
import { RowCard } from "@/components/ui/RowCard";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";

/** Modulene som vises som bildefliser, i fast rekkefølge. Scooter-flisen heter «Traller og scooter». */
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

/** Bildefliser i to kolonner for modulene klubben har slått på. Moduler klubben ikke har, vises ikke. */
export function ModuleTiles({ only }: { only: readonly TileModule[] }) {
  const club = useClub();
  const t = useT();
  const today: TodaySummary | undefined = useToday(club.slug);
  const now = useNow();
  const modules = only.filter((m) => club.features.modules[m]);
  if (modules.length === 0) return null;

  return (
    <ul className="grid grid-cols-2 gap-3">
      {modules.map((m: ModuleId & TileModule) => {
        const { href, external } = moduleHref(club, m);
        return (
          <li key={m}>
            <ImageTile
              href={href}
              external={external}
              image={club.images[m]}
              icon={MODULE_ICON[m]}
              title={t.home.tiles[m]}
              status={statusText(today?.modules[m], t.modules[m].sub, now, t)}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** «Book startid i GolfBox» – åpner GolfBox. Vises bare når klubben har startid-modulen. */
export function StartTimeRow() {
  const club = useClub();
  const t = useT();
  if (!club.features.modules.startid) return null;
  const { href, external } = moduleHref(club, "startid");
  return (
    <RowCard
      href={href}
      external={external}
      image={club.images.startid}
      icon={MODULE_ICON.startid}
      title={t.home.startTime.title}
      sub={t.home.startTime.sub}
      trailing={<IconArrowUpRight size={20} />}
    />
  );
}
