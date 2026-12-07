"use client";
import { PhotoTile } from "@/components/ui/PhotoTile";
import { homeTiles } from "@/lib/domain/home";
import { formatTime } from "@/lib/format";
import { useToday } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";

/**
 * To bildefliser side om side på forsiden: Rangeballer («Til ballmaskinen», «Kjøp») og Simulator («Ledig fra 19:00»,
 * «Book»). Innlogging skjer på siden de åpner, når man kjøper eller booker. Har klubben bare én, fyller den raden.
 */
export function HomeTiles() {
  const club = useClub();
  const t = useT();
  const today = useToday(club.slug);
  const tiles = homeTiles(club);
  if (tiles.length === 0) return null;

  const sim = today?.modules.simulator;
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
      {tiles.map((m) =>
        m === "ballmaskin" ? (
          <PhotoTile
            key={m}
            href={moduleHref(club, m).href}
            image={club.images.ballmaskin}
            icon={MODULE_ICON.ballmaskin}
            title={t.home.tiles.range}
            sub={t.home.tiles.rangeSub}
            action={t.home.tiles.rangeAction}
          />
        ) : (
          <PhotoTile
            key={m}
            href={moduleHref(club, m).href}
            image={club.images.simulator}
            icon={MODULE_ICON.simulator}
            title={t.home.tiles.simulator}
            sub={sim?.kind === "freeFrom" ? fmt(t.home.tiles.simulatorFree, { time: formatTime(sim.at) }) : t.home.tiles.simulatorSub}
            action={t.home.tiles.simulatorAction}
          />
        ),
      )}
    </div>
  );
}
