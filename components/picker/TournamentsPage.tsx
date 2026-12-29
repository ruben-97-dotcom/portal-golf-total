"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconChevronRight } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { byMonth, NEARBY_METERS, signupState, spotsLeft, upcomingTournaments, type Tournament, type TournamentHit } from "@/lib/domain/tournaments";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate, formatTime } from "@/lib/format";
import { usePosition } from "@/lib/hooks/usePosition";
import { useNow } from "@/lib/hooks/useServices";
import { useTournaments } from "@/lib/hooks/useTournaments";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { FilterPill, FilterRow, HomeShell, LocateButton } from "./HomeShell";

export const tournamentHref = (t: Pick<Tournament, "clubSlug" | "id">) => `/${t.clubSlug}/turnering?id=${t.id}`;

/** Turneringer hos klubbene i Clubkey, i nærheten eller i hele landet. `?vis=<id>` (lenken klubben deler) går rett til påmeldingen. */
export function TournamentsPage() {
  const t = useT();
  const s = t.front.tournaments;
  const now = useNow();
  const router = useRouter();
  const { position } = usePosition();
  const wanted = useSearchParams().get("vis");
  const [near, setNear] = useState(false);
  const [list, reload] = useTournaments();
  const target = wanted ? list?.find((x) => x.id === wanted) : undefined;
  useEffect(() => {
    if (target) router.replace(tournamentHref(target));
  }, [target, router]);
  const all = now === undefined || !list ? [] : upcomingTournaments(list, now);
  const months = now === undefined || !list ? [] : byMonth(upcomingTournaments(list, now, { position, near }));
  const waiting = now === undefined || list === undefined || !!target;
  return (
    <HomeShell title={s.title} lead={s.lead}>
      {wanted && list && !target && <p role="alert" className="glass m-0 rounded-[16px] px-4 py-3 text-[14px]">{s.gone}</p>}
      {all.length > 0 && !target && (
        <FilterRow label={s.where}>
          <FilterPill on={!near} onClick={() => setNear(false)}>{s.all}</FilterPill>
          <FilterPill on={near} onClick={() => setNear(true)}>{s.near}</FilterPill>
        </FilterRow>
      )}
      {near && <LocateButton />}
      {waiting ? (
        <div className="glass h-20 animate-pulse rounded-[22px]" aria-busy aria-label={t.live.loading} />
      ) : list === null ? (
        <GlassCard className="flex flex-col items-start gap-3 p-4">
          <p role="alert" className="m-0 text-[14px]">{t.live.offline}</p>
          <PillButton size="sm" onClick={reload}>{t.live.retry}</PillButton>
        </GlassCard>
      ) : months.length === 0 ? (
        (!near || position) && <GlassCard className="p-4 text-[14px] text-muted">{near ? fmt(s.noneNear, { km: NEARBY_METERS / 1000 }) : s.none}</GlassCard>
      ) : (
        months.map((g) => (
          <section key={`${g.year}-${g.month}`} className="mt-2 flex flex-col gap-2.5">
            <SectionHeader title={`${t.common.months[g.month]} ${g.year}`} />
            {g.hits.map((h) => <TournamentCard key={h.tournament.id} hit={h} now={now!} />)}
          </section>
        ))
      )}
    </HomeShell>
  );
}

export function DateTile({ at }: { at: EpochMs }) {
  const t = useT();
  const d = new Date(at);
  return (
    <span className="grid h-[56px] w-[52px] flex-none place-content-center justify-items-center gap-1 rounded-[14px] bg-white text-on-white">
      <b className="text-[22px] leading-none font-bold tabular">{d.getDate()}</b>
      <span className="text-[12px] leading-none font-semibold">{t.common.monthsShort[d.getMonth()]}</span>
    </span>
  );
}

/** Tidspunkt inne i en setning: «man 1. mar kl. 12:00». */
export function inSentence(at: EpochMs, now: EpochMs, labels: Parameters<typeof formatDate>[2]): string {
  const d = formatDate(new Date(at), now, labels);
  return `${d.charAt(0).toLowerCase()}${d.slice(1)} kl. ${formatTime(at)}`;
}

/** «Åpner man 1. mar kl. 12:00», «5 plasser igjen», «Fullt, venteliste». */
export function useSignupLabel(of: Tournament, now: EpochMs): { text: string; className: string } {
  const t = useT();
  const s = t.front.tournaments;
  const state = signupState(of, now);
  const left = spotsLeft(of);
  const text = state === "soon" ? fmt(s.states.soon, { when: inSentence(of.opensAt, now, t.common) }) : left === null && state === "open" ? s.states.unlimited : left === 1 ? s.states.one : fmt(s.states[state], { n: left ?? 0 });
  return { text, className: state === "open" ? "text-sg-signal-soft" : state === "few" || state === "waitlist" ? "text-caution" : "text-muted" };
}

export function TournamentCard({ hit: { tournament: x, meters }, now }: { hit: TournamentHit; now: EpochMs }) {
  const t = useT();
  const label = useSignupLabel(x, now);
  return (
    <Link href={tournamentHref(x)} className="glass flex items-center gap-3.5 rounded-[22px] p-3 pr-4 active:opacity-80">
      <DateTile at={x.startsAt} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[16px] leading-tight font-semibold">{x.name}</b>
        <span className="text-[13px] text-muted">{[x.clubName, meters !== null && fmt(t.front.km, { km: Math.round(meters / 1000) })].filter(Boolean).join(" · ")}</span>
        <span className={`text-[13px] font-semibold ${label.className}`}>{label.text}</span>
      </span>
      <IconChevronRight size={18} className="flex-none text-white/50" />
    </Link>
  );
}

/** Kortet på Klubber-fanen. */
export function TournamentTeaser({ hit: { tournament: x } }: { hit: TournamentHit }) {
  return (
    <Link href={tournamentHref(x)} className="glass flex w-[250px] flex-none snap-start items-center gap-3 rounded-[22px] p-3 active:opacity-80">
      <DateTile at={x.startsAt} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="line-clamp-2 text-[15px] leading-tight font-semibold">{x.name}</b>
        <span className="truncate text-[12px] text-muted">{x.clubName}</span>
      </span>
    </Link>
  );
}
