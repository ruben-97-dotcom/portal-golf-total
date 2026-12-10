"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BackButton, GlassIconButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck, IconHeart, IconMinus, IconPlus } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { formatKr } from "@/lib/format";
import { isMember } from "@/lib/domain/membership";
import { useAuth, useNow } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_PRICES, DEMO_SIMULATOR, setDemoBooking } from "@/lib/preview/demoData";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { MODULE_ICON } from "./moduleLinks";
import { Screen } from "./Screen";

/** 19 → «19:00», 20.5 → «20:30». */
const pad = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;
const DAYS = 7;

/**
 * Simulator: velg dag, simulator, varighet og tid, og book. Ingen bunnmeny, bare den faste linja nederst.
 *
 * FORHÅNDSVISNING MED DEMODATA (lib/preview/demoData.ts): ledige tider, priser og klipp er oppdiktet, og bookingen
 * lagres ikke. Den ekte bookingmotoren kommer i fase 2. Å booke krever innlogging (Vipps).
 */
export function SimulatorPage() {
  const club = useClub();
  const t = useT();
  const router = useRouter();
  const session = useAuth();
  const now = useNow();
  useStatusBar("--ck-bg", "light");

  const sims = Math.max(1, club.facts.simulators);
  const [sim, setSim] = useState(Math.min(2, sims));
  const [day, setDay] = useState(0);
  const [durIdx, setDurIdx] = useState(1);
  const [hour, setHour] = useState<number | null>(firstFree(Math.min(2, sims), 19));
  const [players, setPlayers] = useState(2);
  const [upsell, setUpsell] = useState(false);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const s = t.simulator;
  const duration = DEMO_SIMULATOR.durations[durIdx]!;
  const clipsNeeded = Math.ceil(duration.min / 60);
  // Klipp (simulatorens klippekort) er et medlemstilbud: gjester betaler vanlig pris.
  const member = !!session && isMember(session, club.slug);
  const payWithClip = member && DEMO_SIMULATOR.clipsLeft >= clipsNeeded;
  const total = duration.priceNok + (upsell ? DEMO_SIMULATOR.upsellNok : 0);
  const simName = fmt(s.simName, { n: sim });
  const dayLabel = (offset: number) => (offset === 0 ? t.common.today : now === undefined ? "" : t.common.weekdays[dateAt(now, offset).getDay()]!);
  const endHour = hour === null ? null : hour + duration.min / 60;

  function pickSim(n: number) {
    setSim(n);
    setHour(firstFree(n, hour ?? 19));
  }

  async function book() {
    if (hour === null) return;
    setBusy(true);
    try {
      const current = session ?? (await getServices().auth.signInWithVipps(club.slug));
      const clip = isMember(current, club.slug) && DEMO_SIMULATOR.clipsLeft >= clipsNeeded;
      setDemoBooking({ dayOffset: day, hour, durationMin: duration.min, sim, players, payWithClip: clip, priceNok: total, upsell });
      router.push(`/${club.slug}/book/simulator/bekreftet`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen bottom="sticky" background={false}>
      <div className="relative h-[360px]">
        <ClubPhoto src={club.images.simulator} icon={MODULE_ICON.simulator} className="absolute inset-0 h-full w-full" iconSize={48} />
        <div aria-hidden className="absolute inset-0" style={{ background: "var(--ck-hero-overlay)" }} />
        <div className="absolute inset-x-4 flex items-center justify-between" style={{ top: "calc(16px + env(safe-area-inset-top))" }}>
          <BackButton href={`/${club.slug}/book`} />
          <div className="flex items-center gap-2">
            <DemoBadge tone="onPhoto" />
            <GlassIconButton label={s.save} pressed={saved} onClick={() => setSaved((v) => !v)}>
              <IconHeart size={20} fill={saved ? "currentColor" : "none"} />
            </GlassIconButton>
          </div>
        </div>
        <div className="photo-text absolute right-[18px] bottom-3 left-[18px] flex flex-col gap-1.5">
          <span className="flex gap-1.5">
            <Chip tone="green">{s.chips.trackman}</Chip>
            <Chip>{s.chips.indoor}</Chip>
            <Chip>{fmt(s.chips.open, { hours: DEMO_SIMULATOR.openHours })}</Chip>
          </span>
          <h1 className="m-0 text-[40px] leading-none font-bold headline">{s.title}</h1>
          <span className="text-[13px] text-muted">{fmt(s.place, { club: club.name, where: s.where })}</span>
        </div>
      </div>

      <main className="mt-3 flex flex-col gap-3 px-4">
        <div className="grid grid-cols-3 gap-2">
          <Fact label={s.from} value={formatKr(DEMO_PRICES.simulatorHour)} />
          <Fact label={s.players} value={fmt(s.playersValue, { n: DEMO_SIMULATOR.maxPlayers })} />
          <Fact label={s.bays} value={fmt(s.baysValue, { n: sims })} />
        </div>

        {member && (
          <div className="flex items-center gap-3 rounded-[20px] border border-sg-signal/45 bg-sg-signal/12 px-3.5 py-3">
            <span className="grid h-9 w-9 flex-none place-items-center rounded-[12px] bg-sg-signal text-sg-green-deep">
              <IconCheck size={16} strokeWidth={2.6} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-[15px] font-semibold">{fmt(s.clipsLeft, { n: DEMO_SIMULATOR.clipsLeft })}</b>
              <span className="truncate text-[12px] text-white/80">{s.clipsSub}</span>
            </span>
            <a href={`/${club.slug}/butikk`} className="-my-2 inline-flex min-h-11 items-center text-[13px] font-bold text-sg-signal-soft">
              {s.change}
            </a>
          </div>
        )}

        <SectionHeader title={s.pickDay} size={18} aside={now === undefined ? "" : t.common.months[new Date(now).getMonth()]} className="mt-1" />
        <div role="radiogroup" aria-label={s.pickDay} className="no-scrollbar -mt-1 -mr-4 flex gap-2 overflow-x-auto pr-4">
          {Array.from({ length: DAYS }, (_, i) => {
            const on = i === day;
            return (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setDay(i)}
                className={`flex h-[62px] w-[52px] flex-none flex-col items-center justify-center rounded-[18px] ${on ? "bg-white text-on-white" : "glass text-white"}`}
              >
                <span className={`text-[11px] ${on ? "font-bold" : "font-medium opacity-80"}`}>{dayLabel(i)}</span>
                <span className="text-[20px] leading-tight font-bold">{now === undefined ? "" : dateAt(now, i).getDate()}</span>
              </button>
            );
          })}
        </div>

        {sims > 1 && (
          <>
            <SectionHeader title={s.pickSim} size={18} className="mt-1" />
            <Segmented
              label={s.pickSim}
              value={sim - 1}
              onChange={(i) => pickSim(i + 1)}
              options={Array.from({ length: sims }, (_, i) => ({
                title: fmt(s.simName, { n: i + 1 }),
                sub: fmt(s.freeAt, { hours: (DEMO_SIMULATOR.free[i + 1] ?? []).join(", ") }),
              }))}
            />
          </>
        )}

        <SectionHeader title={s.duration} size={18} className="mt-1" />
        <Segmented
          label={s.duration}
          value={durIdx}
          onChange={setDurIdx}
          options={DEMO_SIMULATOR.durations.map((d) => ({ title: s.durations[String(d.min) as keyof typeof s.durations], sub: formatKr(d.priceNok) }))}
        />

        <SectionHeader title={s.slots} size={18} aside={fmt(s.slotsFor, { sim: simName, day: dayLabel(day).toLocaleLowerCase("nb-NO") })} className="mt-1" />
        <div role="radiogroup" aria-label={s.slots} className="grid grid-cols-4 gap-2">
          {DEMO_SIMULATOR.hours.map((h) => {
            const free = (DEMO_SIMULATOR.free[sim] ?? []).includes(h);
            const last = DEMO_SIMULATOR.lastFree[sim] === h;
            const on = free && h === hour;
            const cls = on
              ? "bg-sg-signal font-bold text-sg-green-deep"
              : !free
                ? "border border-white/6 bg-white/4 text-white/30 line-through"
                : last
                  ? "border border-warn/55 bg-white/10"
                  : "border border-white/16 bg-white/10";
            return (
              <button
                key={h}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!free}
                aria-label={!free ? fmt(s.busy, { time: pad(h) }) : last ? fmt(s.lastFree, { time: pad(h) }) : pad(h)}
                onClick={() => setHour(h)}
                className={`h-11 rounded-[14px] text-[15px] font-semibold tabular ${cls}`}
              >
                {pad(h)}
              </button>
            );
          })}
        </div>
        <div aria-hidden className="-mt-1 flex items-center gap-3.5 text-[11px] text-white/80">
          <Legend className="bg-sg-signal">{s.legendSelected}</Legend>
          <Legend className="border border-warn">{s.legendLast}</Legend>
          <Legend className="bg-white/10">{s.legendBusy}</Legend>
        </div>

        <GlassCard className="flex items-center gap-3 rounded-[20px] px-4 py-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="text-[17px] font-semibold">{s.playerCount}</b>
            <span className="text-[13px] text-white/80">{s.playerSub}</span>
          </span>
          <button type="button" aria-label={s.fewer} disabled={players <= 1} onClick={() => setPlayers((p) => p - 1)} className="grid h-11 w-11 place-items-center rounded-full bg-white/12 disabled:opacity-40">
            <IconMinus size={16} />
          </button>
          <span className="w-6 text-center text-[20px] font-semibold tabular" aria-live="polite">{players}</span>
          <button type="button" aria-label={s.more} disabled={players >= DEMO_SIMULATOR.maxPlayers} onClick={() => setPlayers((p) => p + 1)} className="grid h-11 w-11 place-items-center rounded-full bg-white text-on-white disabled:opacity-40">
            <IconPlus size={16} />
          </button>
        </GlassCard>

        <GlassCard className="flex items-center gap-3 rounded-[22px] p-2.5">
          <ClubPhoto src={club.images.butikk} icon={MODULE_ICON.butikk} className="h-[52px] w-[52px] flex-none rounded-[14px]" iconSize={22} />
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="text-[15px] font-semibold">{s.upsell}</b>
            <span className="truncate text-[12px] text-white/80">{fmt(s.upsellSub, { price: formatKr(DEMO_SIMULATOR.upsellNok) })}</span>
          </span>
          <button
            type="button"
            aria-pressed={upsell}
            aria-label={upsell ? s.upsellAdded : s.upsellAdd}
            onClick={() => setUpsell((v) => !v)}
            className="-m-1.5 grid h-11 w-11 flex-none place-items-center rounded-full"
          >
            <span className={`grid h-8 w-8 place-items-center rounded-full ${upsell ? "bg-sg-signal text-sg-green-deep" : "bg-white text-on-white"}`}>
              {upsell ? <IconCheck size={15} strokeWidth={2.6} /> : <IconPlus size={15} />}
            </span>
          </button>
        </GlassCard>

        <SectionHeader title={s.included} size={18} className="mt-1" />
        <GlassCard as="section" className="flex flex-col gap-2.5 p-3.5">
          {s.includes.map((inc) => (
            <div key={inc.title} className="flex items-start gap-3">
              <span className="mt-0.5 grid h-6 w-6 flex-none place-items-center rounded-full bg-sg-signal/18 text-sg-signal-soft">
                <IconCheck size={13} strokeWidth={2.6} />
              </span>
              <span className="flex flex-col">
                <b className="text-[15px] font-semibold">{inc.title}</b>
                <span className="text-[12px] text-white/80">{inc.sub}</span>
              </span>
            </div>
          ))}
        </GlassCard>
        <p className="text-[12px] leading-relaxed text-white/80">{s.terms}</p>
      </main>

      <StickyActionBar
        summary={
          <>
            <span className="truncate text-[12px] text-white/80">
              {hour === null || endHour === null ? " " : fmt(s.summary, { day: dayLabel(day), from: pad(hour), to: pad(endHour), sim: simName })}
            </span>
            <span className="inline-flex items-baseline gap-2">
              {payWithClip ? (
                <>
                  <b className="text-[20px] font-bold">{clipsNeeded === 1 ? s.oneClip : fmt(s.clips, { n: clipsNeeded })}</b>
                  <span className="text-[12px] text-white/80">{fmt(s.orPrice, { price: formatKr(total) })}</span>
                </>
              ) : (
                <b className="text-[20px] font-bold">{formatKr(total)}</b>
              )}
            </span>
          </>
        }
        action={
          <button
            type="button"
            onClick={book}
            disabled={busy || hour === null || session === undefined}
            className="inline-flex min-h-[54px] flex-none items-center rounded-full bg-sg-signal px-6 text-[16px] font-bold text-sg-green-deep transition active:scale-[0.97] disabled:opacity-60"
          >
            {hour === null ? s.slots : fmt(s.bookAt, { time: pad(hour) })}
          </button>
        }
      />
    </Screen>
  );
}

/** Første ledige time på simulatoren, helst `prefer`. */
function firstFree(sim: number, prefer: number): number | null {
  const free = DEMO_SIMULATOR.free[sim] ?? [];
  return free.includes(prefer) ? prefer : (free[0] ?? null);
}

function dateAt(now: number, offset: number): Date {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return d;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <GlassCard className="flex flex-col rounded-[18px] px-3 py-2.5">
      <span className="text-[11px] text-white/80">{label}</span>
      <b className="text-[17px] font-semibold">{value}</b>
    </GlassCard>
  );
}

function Legend({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-3 w-3 rounded-[4px] ${className}`} />
      {children}
    </span>
  );
}

/** Segmentert valg i glass (simulator, varighet): valgt segment hvitt. */
function Segmented({ label, options, value, onChange }: { label: string; options: { title: string; sub: string }[]; value: number; onChange: (i: number) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="glass grid gap-1 rounded-[16px] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o, i) => {
        const on = i === value;
        return (
          <button
            key={o.title}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(i)}
            className={`flex min-h-12 flex-col items-center justify-center rounded-[12px] px-1 py-1.5 ${on ? "bg-white text-on-white" : "text-white"}`}
          >
            <b className="text-[15px] font-semibold">{o.title}</b>
            <span className={`text-[11px] ${on ? "text-on-white-muted" : "text-white/80"}`}>{o.sub}</span>
          </button>
        );
      })}
    </div>
  );
}
