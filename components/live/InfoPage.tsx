"use client";
import Link from "next/link";
import { useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { CourseStatusCard } from "@/components/club/CourseStatusCard";
import { AboutClub } from "@/components/club/MePage";
import { PageHeader } from "@/components/club/PageHeader";
import { Screen } from "@/components/club/Screen";
import { TournamentCard } from "@/components/picker/TournamentsPage";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconArrowRight, IconCourse, IconFlag } from "@/components/ui/icons";
import { pillClass } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { assetUrl } from "@/lib/assetUrl";
import { formatHoleList } from "@/lib/domain/courseStatus";
import { upcomingTournaments } from "@/lib/domain/tournaments";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { demoClubTournaments } from "@/lib/preview/tournaments";

/** Inngangen til banespillet, for klubber som har banen i 3D. */
function GameCard() {
  const club = useClub();
  const s = useT().game;
  return (
    <Link href={`/${club.slug}/info/spill`} className="relative flex min-h-[172px] flex-col justify-end overflow-hidden rounded-[24px] p-4">
      <span aria-hidden className="absolute inset-0 bg-fallback bg-cover bg-center" style={{ backgroundImage: `url(${assetUrl(`/bane3d/${club.course3d}/kort.webp`)})` }} />
      <span aria-hidden className="absolute inset-0" style={{ background: "var(--ck-tile-overlay)" }} />
      <span className="photo-text relative flex items-end gap-3">
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-[21px] leading-tight font-bold">{s.cardTitle}</b>
          <span className="text-[14px]">{s.cardSub}</span>
        </span>
        <span className={pillClass("green", "sm")}>{s.cardOpen}</span>
      </span>
    </Link>
  );
}

/**
 * Info-fanen: banestatus, klubbens kommende turneringer og om klubben. Turneringene er eksempler til klubbene kan legge
 * dem inn i portalen, og vises bare hos testkundene.
 */
export function InfoPage() {
  const club = useClub();
  const t = useT();
  const s = t.info;
  const now = useNow();
  const [open, setOpen] = useState<string | null>(null);
  const hits = now === undefined ? [] : upcomingTournaments(demoClubTournaments(club, now), now);
  const f = club.facts;
  const facts = [
    { label: s.holes, value: String(f.holes) },
    f.par !== null && { label: s.par, value: String(f.par) },
    f.simulators > 0 && { label: s.simulators, value: String(f.simulators) },
    f.carts > 0 && { label: s.carts, value: String(f.carts) },
  ].filter((x) => x !== false);
  const offers = [f.range && s.range, f.proshop && s.proshop, f.cafe && s.cafe].filter((x) => x !== false);
  return (
    <Screen>
      <PageHeader title={s.title} sub={club.name} />
      <main className="flex flex-col gap-3 px-4">
        <CourseStatusCard />
        {club.course3d && <GameCard />}

        <SectionHeader title={s.tournaments} className="mt-3" />
        {now === undefined ? (
          <div className="glass h-20 animate-pulse rounded-[22px]" aria-busy />
        ) : hits.length === 0 ? (
          <GlassCard className="p-4 text-[14px] text-muted">{s.noTournaments}</GlassCard>
        ) : (
          <>
            <p className="m-0 px-1 text-[13px] text-muted">{s.example}</p>
            {hits.map((h) => (
              <TournamentCard key={h.tournament.id} hit={h} now={now} open={open === h.tournament.id} toggle={() => setOpen(open === h.tournament.id ? null : h.tournament.id)} />
            ))}
          </>
        )}
        <Link href="/turneringer" className="inline-flex min-h-11 items-center gap-1.5 self-start px-1 text-[14px] font-semibold text-sg-signal-soft">
          {s.otherClubs}
          <IconArrowRight size={16} />
        </Link>

        <SectionHeader title={s.club} className="mt-1" />
        <GlassCard className="p-4">
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
            {facts.map((x) => (
              <div key={x.label} className="flex flex-col">
                <dt className="text-[12px] text-muted">{x.label}</dt>
                <dd className="m-0 text-[22px] leading-tight font-semibold tabular">{x.value}</dd>
              </div>
            ))}
          </dl>
          {offers.length > 0 && <p className="mt-3 mb-0 border-t border-divider pt-3 text-[14px] text-muted">{fmt(s.alsoHere, { what: formatHoleList(offers, t.common.and) })}</p>}
        </GlassCard>
        <GlassCard className="px-3.5">
          {club.features.modules.kurs && <GlassRow href={`/${club.slug}/kurs`} icon={IconFlag} title={s.courses} sub={s.coursesSub} />}
          <GlassRow href="/?velg=1" icon={IconCourse} title={t.me.switchClub} sub={club.name} last />
        </GlassCard>
        <AboutClub />
      </main>
    </Screen>
  );
}
