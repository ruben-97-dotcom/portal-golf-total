"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ClubLogo } from "@/components/club/ClubLogo";
import { IconChevronRight, IconLocate, IconSearch } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { byDistance, nearestClub, NEAREST_AUTO_OPEN_METERS, searchClubs } from "@/lib/domain/clubs";
import { upcomingTournaments } from "@/lib/domain/tournaments";
import { locate, usePosition } from "@/lib/hooks/usePosition";
import { useNow, useSelectedClub } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useTournaments } from "@/lib/hooks/useTournaments";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { HomeShell } from "./HomeShell";
import { TournamentTeaser } from "./TournamentsPage";

/**
 * Forsiden: velg klubb – nærmeste med posisjon, eller søk (som i SafeGolf-appen) – og de neste turneringene.
 * Valgt klubb huskes: neste gang åpner appen rett på klubben. «Bytt klubb» kommer hit med ?velg=1.
 */
export function ClubPicker() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const services = getServices();
  const clubs = services.clubs.list();
  const remembered = useSelectedClub();
  const choosing = params.get("velg") === "1";
  const now = useNow();
  const { state, position } = usePosition();

  const [query, setQuery] = useState("");
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!choosing && remembered && services.clubs.get(remembered)) router.replace(`/${remembered}`);
  }, [choosing, remembered, router, services.clubs]);

  const [tournaments] = useTournaments();
  const hits = useMemo(() => byDistance(searchClubs([...clubs], query), position), [clubs, query, position]);

  async function findNearest() {
    setNote(null);
    const here = await locate();
    const best = here && nearestClub([...clubs], here);
    if (!best) return setNote(t.picker.geoFailed);
    if (best.meters > NEAREST_AUTO_OPEN_METERS) return setNote(fmt(t.picker.farAway, { name: best.club.name, km: Math.round(best.meters / 1000) }));
    router.push(`/${best.club.slug}`);
  }

  // Unngå at lista blinker forbi før vi sender brukeren til klubben de valgte sist.
  if (remembered === undefined || (!choosing && remembered && services.clubs.get(remembered))) {
    return <div className="min-h-dvh bg-bg" aria-busy />;
  }

  const next = now === undefined || !tournaments ? [] : upcomingTournaments(tournaments, now, { position }).slice(0, 5);
  return (
    <HomeShell title={t.picker.title} lead={t.picker.intro}>
      <div className="flex gap-2">
        <label className="glass flex h-[52px] min-w-0 flex-1 items-center gap-3 rounded-full px-5 focus-within:outline-2 focus-within:outline-white">
          <IconSearch size={20} className="flex-none text-muted" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.picker.search} aria-label={t.picker.search} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
        </label>
        <button type="button" onClick={findNearest} disabled={state === "locating"} aria-label={state === "locating" ? t.picker.locating : t.picker.nearest} className="grid h-[52px] w-[52px] flex-none place-items-center rounded-full bg-sg-signal text-sg-green-deep disabled:opacity-60">
          <IconLocate size={22} />
        </button>
      </div>
      <p className={note ? "m-0 text-[14px] text-white/85" : "sr-only"} aria-live="polite">{note ?? ""}</p>

      {hits.length === 0 ? (
        <p className="m-0 text-muted">{t.picker.none}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {hits.map(({ club: c, meters }) => (
            <li key={c.slug}>
              <Link href={`/${c.slug}`} className="glass flex min-h-[76px] items-center gap-3.5 rounded-[22px] p-2.5 pr-4 active:opacity-80">
                <ClubLogo club={c} size={56} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="truncate text-[17px] font-semibold">{c.name}</b>
                  <span className="truncate text-[13px] text-muted">
                    {[c.address.city, meters === null || c.test ? fmt(t.picker.holes, { n: c.facts.holes }) : fmt(t.front.km, { km: Math.round(meters / 1000) }), remembered === c.slug && t.picker.remembered].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <IconChevronRight size={18} className="flex-none text-white/50" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!query && next.length > 0 && now !== undefined && (
        <section className="mt-3 flex flex-col gap-3">
          <SectionHeader title={t.front.tournaments.next} href="/turneringer" linkLabel={t.front.seeAll} arrow />
          <div className="-mx-4 flex snap-x gap-2.5 overflow-x-auto px-4 [scroll-padding-inline:16px] [scrollbar-width:none]">
            {next.map((h) => <TournamentTeaser key={h.tournament.id} hit={h} />)}
          </div>
        </section>
      )}
    </HomeShell>
  );
}
