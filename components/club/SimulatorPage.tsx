"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BackButton, GlassIconButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck, IconHeart } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { addDays, slotFits, startHours } from "@/lib/domain/booking";
import { formatDate, formatKr } from "@/lib/format";
import { isMember } from "@/lib/domain/membership";
import { useAuth, useNow } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_PRICES, DEMO_SIMULATOR, demoFreeHours, setDemoBooking } from "@/lib/preview/demoData";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { Fact, Legend, pad, Segmented } from "./BookingParts";
import { DatePicker } from "./DatePicker";
import { MODULE_ICON } from "./moduleLinks";
import { Screen } from "./Screen";

/** Tidene delt i morgen, dag og kveld, så 17 starttider (06–22) er lette å lese. */
const PERIODS = [
  { id: "morning", from: 6, to: 11 },
  { id: "day", from: 12, to: 17 },
  { id: "evening", from: 18, to: 22 },
] as const;

/**
 * Simulator: velg dag i kalenderen (ut neste måned), varighet og tid (06–23), og hvilken simulator når flere er
 * ledige. Hver tid viser hvilke simulatorer som er ledige («Sim 1 · 2»). Ingen bunnmeny, bare den faste linja nederst.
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

  const sims = DEMO_SIMULATOR.bays;
  const [day, setDay] = useState(0);
  const [durIdx, setDurIdx] = useState(1);
  const [hour, setHour] = useState<number | null>(null);
  const [pickedSim, setPickedSim] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const s = t.simulator;
  const duration = DEMO_SIMULATOR.durations[durIdx]!;
  const clipsNeeded = Math.ceil(duration.min / 60);
  // Klipp (simulatorens klippekort) er et medlemstilbud: gjester betaler vanlig pris.
  const member = !!session && isMember(session, club.slug);
  const payWithClip = member && DEMO_SIMULATOR.clipsLeft >= clipsNeeded;
  const total = duration.priceNok;

  // Hvilke simulatorer som er ledige på hver starttid den valgte dagen (demodata), for den valgte varigheten.
  const date = now === undefined ? null : addDays(new Date(now), day);
  const notBefore = now !== undefined && day === 0 ? new Date(now).getHours() + 1 : -Infinity;
  const freeBySim = date ? Array.from({ length: sims }, (_, i) => demoFreeHours(day, i + 1, date.getDay())) : [];
  const simsAt = (h: number) =>
    freeBySim.flatMap((free, i) => (slotFits(free, h, duration.min, DEMO_SIMULATOR.close, notBefore) ? [i + 1] : []));
  const hours = startHours(DEMO_SIMULATOR.open, DEMO_SIMULATOR.close);
  const bookable = hours.filter((h) => simsAt(h).length > 0);
  const lastFree = bookable.at(-1) ?? null;
  // Valgt tid må fortsatt gå når dag eller varighet endres; ellers er ingen tid valgt.
  const selHour = hour !== null && bookable.includes(hour) ? hour : null;
  const freeSims = selHour === null ? [] : simsAt(selHour);
  const sim = pickedSim !== null && freeSims.includes(pickedSim) ? pickedSim : (freeSims[0] ?? null);
  const simName = sim === null ? "" : fmt(s.simName, { n: sim });
  const dayLabel = date && now !== undefined ? formatDate(date, now, t.common) : "";
  const endHour = selHour === null ? null : selHour + duration.min / 60;
  const allSims = Array.from({ length: sims }, (_, i) => i + 1);

  // Første gang: er dagen i dag forbi, gå til i morgen. Foreslå så første ledige tid fra kl. 19.
  const autoDay = useRef(false);
  useEffect(() => {
    if (now === undefined) return;
    if (!autoDay.current) {
      autoDay.current = true;
      if (day === 0 && bookable.length === 0) return setDay(1);
    }
    if (hour === null && bookable.length) setHour(bookable.find((h) => h >= 19) ?? bookable[0]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now === undefined, day]);

  async function book() {
    if (selHour === null || sim === null) return;
    setBusy(true);
    try {
      const current = session ?? (await getServices().auth.signInWithVipps(club.slug));
      const clip = isMember(current, club.slug) && DEMO_SIMULATOR.clipsLeft >= clipsNeeded;
      setDemoBooking({ dayOffset: day, hour: selHour, durationMin: duration.min, sim, payWithClip: clip, priceNok: total });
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
            <Link href={`/${club.slug}/butikk`} className="-my-2 inline-flex min-h-11 items-center text-[13px] font-bold text-sg-signal-soft">
              {s.change}
            </Link>
          </div>
        )}

        <SectionHeader title={s.pickDay} size={18} aside={dayLabel} className="mt-1" />
        {now === undefined ? <div className="glass h-[330px] rounded-[22px]" aria-busy /> : <DatePicker now={now} value={day} onChange={setDay} />}

        <SectionHeader title={s.duration} size={18} className="mt-1" />
        <Segmented
          label={s.duration}
          value={durIdx}
          onChange={setDurIdx}
          options={DEMO_SIMULATOR.durations.map((d) => ({ title: s.durations[String(d.min) as keyof typeof s.durations], sub: formatKr(d.priceNok) }))}
        />

        <SectionHeader title={s.slots} size={18} aside={fmt(s.slotsFor, { day: dayLabel })} className="mt-1" />
        {now !== undefined && bookable.length === 0 && <p className="glass m-0 rounded-[18px] px-4 py-3 text-[14px] text-muted">{s.noneFree}</p>}
        <div role="radiogroup" aria-label={s.slots} className="flex flex-col gap-3">
          {PERIODS.map((p) => (
            <div key={p.id} className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold tracking-[0.08em] text-white/60 uppercase">{s.periods[p.id]}</span>
              <div className="grid grid-cols-4 gap-2">
                {hours
                  .filter((h) => h >= p.from && h <= p.to)
                  .map((h) => {
                    const at = now === undefined ? [] : simsAt(h);
                    const free = at.length > 0;
                    const passed = h < notBefore;
                    const last = h === lastFree;
                    const on = free && h === selHour;
                    const cls = on
                      ? "bg-sg-signal text-sg-green-deep"
                      : !free
                        ? "border border-white/6 bg-white/4 text-white/30"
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
                        aria-label={
                          passed
                            ? fmt(s.passed, { time: pad(h) })
                            : !free
                              ? fmt(s.busy, { time: pad(h) })
                              : fmt(last ? s.lastFree : s.slotAria, { time: pad(h), sims: at.map((n) => fmt(s.simName, { n })).join(", ") })
                        }
                        onClick={() => setHour(h)}
                        className={`flex h-[58px] flex-col items-center justify-center rounded-[16px] tabular ${cls}`}
                      >
                        <span className={`text-[17px] font-bold ${!free ? "line-through" : ""}`}>{pad(h)}</span>
                        {free && sims > 1 && (
                          <span aria-hidden className="mt-0.5 flex gap-[3px]">
                            {allSims.map((n) => {
                              const ok = at.includes(n);
                              const look = on
                                ? ok
                                  ? "bg-sg-green-deep text-sg-signal"
                                  : "text-sg-green-deep/45"
                                : ok
                                  ? "bg-sg-signal/25 text-sg-signal-soft"
                                  : "text-white/30 line-through";
                              return (
                                <span key={n} className={`grid h-4 w-4 place-items-center rounded-full text-[10px] leading-none font-bold ${look}`}>
                                  {n}
                                </span>
                              );
                            })}
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
        <div aria-hidden className="-mt-1 flex items-center gap-3.5 text-[11px] text-white/80">
          <Legend className="bg-sg-signal">{s.legendSelected}</Legend>
          <Legend className="border border-warn">{s.legendLast}</Legend>
          <Legend className="bg-white/10">{s.legendBusy}</Legend>
        </div>
        {sims > 1 && <p className="m-0 -mt-1.5 text-[11px] text-white/70">{s.simLegend}</p>}

        {/* Hvilken simulator: velg selv når flere er ledige på tiden, ellers står det hvilken du får. */}
        {sims > 1 && selHour !== null && sim !== null && (
          <>
            <SectionHeader title={s.pickSim} size={18} aside={fmt(s.pickSimSub, { n: freeSims.length, total: sims, time: pad(selHour) })} className="mt-1" />
            <div role="radiogroup" aria-label={s.pickSim} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${sims}, minmax(0, 1fr))` }}>
              {allSims.map((n) => {
                const ok = freeSims.includes(n);
                const on = n === sim;
                return (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={!ok}
                    onClick={() => setPickedSim(n)}
                    className={`relative flex min-h-[96px] flex-col items-center justify-center gap-1 rounded-[18px] p-2 transition ${
                      on ? "border-[1.5px] border-sg-signal bg-sg-signal-tint" : ok ? "glass" : "border border-white/6 bg-white/4 text-white/35"
                    }`}
                  >
                    {on && (
                      <span className="absolute top-2 right-2 grid h-5 w-5 place-items-center rounded-full bg-sg-signal text-sg-green-deep">
                        <IconCheck size={11} strokeWidth={3} />
                      </span>
                    )}
                    <MODULE_ICON.simulator size={22} />
                    <b className="text-[14px] font-semibold">{fmt(s.simName, { n })}</b>
                    <span className={`text-[12px] font-semibold ${on ? "text-sg-signal-soft" : ok ? "text-sg-signal-soft/90" : ""}`}>{on ? s.simPicked : ok ? s.simFree : s.simBusy}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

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
              {selHour === null || endHour === null ? " " : fmt(s.summary, { day: dayLabel, from: pad(selHour), to: pad(endHour), sim: simName })}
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
            disabled={busy || selHour === null || sim === null || session === undefined}
            className="inline-flex min-h-[54px] flex-none items-center rounded-full bg-sg-signal px-6 text-[16px] font-bold text-sg-green-deep transition active:scale-[0.97] disabled:opacity-60"
          >
            {selHour === null ? s.slots : fmt(s.bookAt, { time: pad(selHour) })}
          </button>
        }
      />
    </Screen>
  );
}
