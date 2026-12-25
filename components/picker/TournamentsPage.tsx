"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconChevronDown } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { byMonth, NEARBY_METERS, signupState, spotsLeft, TOURNAMENT_FORMATS, upcomingTournaments, type Tournament, type TournamentFormat, type TournamentHit } from "@/lib/domain/tournaments";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { usePosition } from "@/lib/hooks/usePosition";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { demoTournaments } from "@/lib/preview/tournaments";
import { FilterPill, FilterRow, HomeShell, LocateButton } from "./HomeShell";

/** Turneringer hos klubbene i Clubkey, i nærheten eller i hele landet. Eksempler til klubbene kan legge dem inn i portalen. */
export function TournamentsPage() {
  const t = useT();
  const s = t.front.tournaments;
  const now = useNow();
  const { position } = usePosition();
  const wanted = useSearchParams().get("vis");
  const [near, setNear] = useState(false);
  const [format, setFormat] = useState<TournamentFormat | null>(null);
  const [open, setOpen] = useState<string | null>(wanted);
  const months = now === undefined ? [] : byMonth(upcomingTournaments(demoTournaments(now), now, { position, near, format }));
  return (
    <HomeShell title={s.title} lead={s.lead}>
      <p className="m-0 rounded-[16px] bg-sg-signal-tint px-4 py-3 text-[13px] text-sg-signal-soft">{s.example}</p>
      <FilterRow label={s.where}>
        <FilterPill on={!near} onClick={() => setNear(false)}>{s.all}</FilterPill>
        <FilterPill on={near} onClick={() => setNear(true)}>{s.near}</FilterPill>
      </FilterRow>
      {near && <LocateButton />}
      <FilterRow label={s.format}>
        <FilterPill on={format === null} onClick={() => setFormat(null)}>{s.allFormats}</FilterPill>
        {TOURNAMENT_FORMATS.map((f) => <FilterPill key={f} on={format === f} onClick={() => setFormat(f)}>{s.formats[f]}</FilterPill>)}
      </FilterRow>
      {now !== undefined && months.length === 0 && (!near || position) && (
        <GlassCard className="p-4 text-[14px] text-muted">{near ? fmt(s.noneNear, { km: NEARBY_METERS / 1000 }) : s.none}</GlassCard>
      )}
      {now !== undefined &&
        months.map((g) => (
          <section key={`${g.year}-${g.month}`} className="mt-2 flex flex-col gap-2.5">
            <SectionHeader title={`${t.common.months[g.month]} ${g.year}`} />
            {g.hits.map((h) => <TournamentCard key={h.tournament.id} hit={h} now={now} open={open === h.tournament.id} toggle={() => setOpen(open === h.tournament.id ? null : h.tournament.id)} />)}
          </section>
        ))}
    </HomeShell>
  );
}

function DateTile({ at }: { at: EpochMs }) {
  const t = useT();
  const d = new Date(at);
  return (
    <span className="grid h-[56px] w-[52px] flex-none place-content-center justify-items-center gap-1 rounded-[14px] bg-white text-on-white">
      <b className="text-[22px] leading-none font-bold tabular">{d.getDate()}</b>
      <span className="text-[12px] leading-none font-semibold">{t.common.monthsShort[d.getMonth()]}</span>
    </span>
  );
}

function Spots({ of, now }: { of: Tournament; now: EpochMs }) {
  const s = useT().front.tournaments;
  const state = signupState(of, now);
  return <span className={`text-[13px] font-semibold ${state === "open" ? "text-sg-signal-soft" : state === "few" ? "text-caution" : "text-muted"}`}>{fmt(s.states[state], { n: spotsLeft(of) })}</span>;
}

export function TournamentCard({ hit: { tournament: x, meters }, now, open, toggle }: { hit: TournamentHit; now: EpochMs; open: boolean; toggle: () => void }) {
  const t = useT();
  const s = t.front.tournaments;
  const row = (label: string, value: string) => (
    <div className="flex justify-between gap-4 border-t border-divider py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="m-0 text-right font-semibold">{value}</dd>
    </div>
  );
  const day = (at: EpochMs) => formatDate(new Date(at), now, t.common);
  return (
    <GlassCard as="article">
      <button type="button" aria-expanded={open} onClick={toggle} className="flex w-full items-center gap-3.5 p-3 pr-4 text-left">
        <DateTile at={x.startsAt} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-[16px] leading-tight font-semibold">{x.name}</b>
          <span className="text-[13px] text-muted">{[x.clubName, meters !== null && fmt(t.front.km, { km: Math.round(meters / 1000) })].filter(Boolean).join(" · ")}</span>
          <Spots of={x} now={now} />
        </span>
        <IconChevronDown size={18} className={`flex-none text-white/60 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 text-[14px]">
          <dl className="m-0">
            {row(s.start, `${day(x.startsAt)} ${formatTime(x.startsAt)}`)}
            {row(s.format, `${s.formats[x.format]}, ${fmt(t.picker.holes, { n: x.holes })}`)}
            {row(s.hcp, x.maxHcp === null ? s.anyone : fmt(s.maxHcp, { n: x.maxHcp }))}
            {row(s.price, formatPrice(x.priceNok))}
            {row(s.deadline, day(x.signupBy))}
          </dl>
          <p className="mt-1 mb-0 text-[13px] text-muted">{s.signupSoon}</p>
        </div>
      )}
    </GlassCard>
  );
}

/** Kortet på Klubber-fanen. */
export function TournamentTeaser({ hit: { tournament: x } }: { hit: TournamentHit }) {
  const t = useT();
  return (
    <Link href={`/turneringer?vis=${x.id}`} className="glass flex w-[250px] flex-none snap-start items-center gap-3 rounded-[22px] p-3 active:opacity-80">
      <DateTile at={x.startsAt} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <b className="line-clamp-2 text-[15px] leading-tight font-semibold">{x.name}</b>
        <span className="truncate text-[12px] text-muted">{x.city} · {t.front.tournaments.exampleShort}</span>
      </span>
    </Link>
  );
}
