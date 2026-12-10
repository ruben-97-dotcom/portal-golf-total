"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconWarn } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { basketCount, basketLines, basketTotal, type Basket } from "@/lib/domain/basket";
import { addDays } from "@/lib/domain/booking";
import { formatDate, formatKr } from "@/lib/format";
import { useAuth, useCourseConditions, useNow } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_GOLFBIL, DEMO_REFRESHMENTS, DEMO_SCOOTER, demoFreeCarts, setDemoCartBooking, type VehicleKind } from "@/lib/preview/demoData";
import { getServices } from "@/lib/services";
import { Fact, Legend, pad, Segmented } from "./BookingParts";
import { useClub } from "./ClubContext";
import { DatePicker } from "./DatePicker";
import { MODULE_ICON } from "./moduleLinks";
import { RefreshmentPicker } from "./RefreshmentPicker";
import { Screen } from "./Screen";

const PERIODS = [
  { id: "morning", from: 7, to: 11 },
  { id: "day", from: 12, to: 17 },
] as const;

/** Varighet i minutter → «2 t 30 min». */
const hm = (min: number) => `${Math.floor(min / 60)} t${min % 60 ? ` ${min % 60} min` : ""}`;

/**
 * Golfbil: velg dag, 9 eller 18 hull og starttid, og book. Hver starttid viser hvor mange biler som er ledige.
 * Golfbilforbud eller stengt bane i banestatus (demopanelet) stenger dagen i dag. Etter booking får man koden til bilen.
 *
 * FORHÅNDSVISNING MED DEMODATA (lib/preview/demoData.ts): ledige biler, priser og koden er oppdiktet, og bookingen
 * lagres ikke. Den ekte bookingmotoren kommer i fase 2. Å booke krever innlogging (Vipps).
 */
export function GolfCartPage({ kind = "golfbil" }: { kind?: VehicleKind }) {
  const club = useClub();
  const t = useT();
  // Scooteren bruker golfbilens tekster med egne ord der det skiller.
  const g = kind === "scooter" ? { ...t.golfbil, ...t.scooter } : t.golfbil;
  const V = kind === "scooter" ? DEMO_SCOOTER : DEMO_GOLFBIL;
  const router = useRouter();
  const session = useAuth();
  const now = useNow();
  const course = useCourseConditions(club.slug);
  useStatusBar("--ck-bg", "light");

  const fleet = Math.max(1, kind === "scooter" ? club.facts.scooters : club.facts.carts);
  const [day, setDay] = useState(0);
  const [roundIdx, setRoundIdx] = useState(1);
  const [hour, setHour] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [basket, setBasket] = useState<Basket>({});
  const round = V.rounds[roundIdx]!;
  const extrasNok = basketTotal(basket, DEMO_REFRESHMENTS);
  const extrasCount = basketCount(basket);

  const date = now === undefined ? null : addDays(new Date(now), day);
  const dayLabel = date && now !== undefined ? formatDate(date, now, t.common) : "";
  // I dag: golfbilforbud eller stengt bane stenger dagen, og timer som har begynt kan ikke bookes.
  const blockedToday = day === 0 && course !== undefined && (course.cartBan || !course.open);
  const notBefore = now !== undefined && day === 0 ? new Date(now).getHours() + 1 : -Infinity;
  const hours = Array.from({ length: V.lastStart - V.firstStart + 1 }, (_, i) => V.firstStart + i);
  const freeAt = (h: number) => (date === null || blockedToday || h < notBefore ? 0 : demoFreeCarts(day + (kind === "scooter" ? 3 : 0), h, fleet, date.getDay()));
  const bookable = hours.filter((h) => freeAt(h) > 0);
  const selHour = hour !== null && bookable.includes(hour) ? hour : null;

  // Første gang: er dagen i dag forbi, gå til i morgen. Foreslå så første ledige tid fra kl. 10.
  const autoDay = useRef(false);
  useEffect(() => {
    if (now === undefined) return;
    if (!autoDay.current) {
      autoDay.current = true;
      if (day === 0 && !blockedToday && bookable.length === 0) return setDay(1);
    }
    if (hour === null && bookable.length) setHour(bookable.find((h) => h >= 10) ?? bookable[0]!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now === undefined, day]);

  async function book() {
    if (selHour === null) return;
    setBusy(true);
    try {
      if (!session) await getServices().auth.signInWithVipps(club.slug);
      setDemoCartBooking({
        kind,
        dayOffset: day,
        hour: selHour,
        holes: round.holes,
        durationMin: round.min,
        cartNok: round.priceNok,
        extras: basketLines(basket, DEMO_REFRESHMENTS).map((l) => ({ name: l.item.name, qty: l.qty, sumNok: l.sumNok })),
        priceNok: round.priceNok + extrasNok,
      });
      router.push(`/${club.slug}/book/${kind}/bekreftet`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen bottom="sticky" background={false}>
      <div className="relative h-[320px]">
        <ClubPhoto src={club.images[kind]} icon={MODULE_ICON[kind]} className="absolute inset-0 h-full w-full" iconSize={48} />
        <div aria-hidden className="absolute inset-0" style={{ background: "var(--ck-hero-overlay)" }} />
        <div className="absolute inset-x-4 flex items-center justify-between" style={{ top: "calc(16px + env(safe-area-inset-top))" }}>
          <BackButton href={`/${club.slug}/book`} />
          <DemoBadge tone="onPhoto" />
        </div>
        <div className="photo-text absolute right-[18px] bottom-3 left-[18px] flex flex-col gap-1.5">
          <span className="flex gap-1.5">
            <Chip tone="green">{g.chips.electric}</Chip>
            <Chip>{g.chips.seats}</Chip>
          </span>
          <h1 className="m-0 text-[40px] leading-none font-bold headline">{g.title}</h1>
          <span className="text-[13px] text-muted">{fmt(g.place, { club: club.name })}</span>
        </div>
      </div>

      <main className="mt-3 flex flex-col gap-3 px-4">
        <div className="grid grid-cols-3 gap-2">
          <Fact label={g.from} value={formatKr(V.rounds[0]!.priceNok)} />
          <Fact label={g.round} value={`9 / 18`} />
          <Fact label={g.fleet} value={fmt(g.fleetValue, { n: fleet })} />
        </div>

        {/* Klubbens påminnelse (f.eks. Haugaland: registrer deg i proshopen før du spiller). */}

        <SectionHeader title={g.pickDay} size={18} aside={dayLabel} className="mt-1" />
        {now === undefined ? <div className="glass h-[330px] rounded-[22px]" aria-busy /> : <DatePicker now={now} value={day} onChange={setDay} />}

        <SectionHeader title={g.pickRound} size={18} className="mt-1" />
        <Segmented
          label={g.pickRound}
          value={roundIdx}
          onChange={setRoundIdx}
          options={V.rounds.map((r) => ({ title: fmt(g.holes, { n: r.holes }), sub: fmt(g.roundSub, { time: hm(r.min), price: formatKr(r.priceNok) }) }))}
        />

        <SectionHeader title={g.slots} size={18} aside={g.slotsSub} className="mt-1" />
        {blockedToday ? (
          <div className="flex items-start gap-3 rounded-[18px] border border-warn/50 bg-warn/12 px-3.5 py-3">
            <IconWarn size={20} className="mt-0.5 flex-none text-warn" />
            <span className="flex flex-col">
              <b className="text-[15px] font-semibold">{course?.cartBan ? g.banTitle : g.closedTitle}</b>
              <span className="text-[13px] text-white/80">{course?.cartBan ? g.banText : g.closedText}</span>
            </span>
          </div>
        ) : (
          now !== undefined && bookable.length === 0 && <p className="glass m-0 rounded-[18px] px-4 py-3 text-[14px] text-muted">{g.noneFree}</p>
        )}
        <div role="radiogroup" aria-label={g.slots} className="flex flex-col gap-3">
          {PERIODS.map((p) => (
            <div key={p.id} className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold tracking-[0.08em] text-white/60 uppercase">{g.periods[p.id]}</span>
              <div className="grid grid-cols-4 gap-2">
                {hours
                  .filter((h) => h >= p.from && h <= p.to)
                  .map((h) => {
                    const n = now === undefined ? 0 : freeAt(h);
                    const free = n > 0;
                    const few = free && n <= 2;
                    const on = free && h === selHour;
                    const cls = on
                      ? "bg-sg-signal text-sg-green-deep"
                      : !free
                        ? "border border-white/6 bg-white/4 text-white/30"
                        : few
                          ? "border border-warn/55 bg-white/10"
                          : "border border-white/16 bg-white/10";
                    return (
                      <button
                        key={h}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={!free}
                        aria-label={h < notBefore ? fmt(g.passedAria, { time: pad(h) }) : free ? fmt(g.slotAria, { time: pad(h), n }) : fmt(g.fullAria, { time: pad(h) })}
                        onClick={() => setHour(h)}
                        className={`flex h-[58px] flex-col items-center justify-center rounded-[16px] tabular ${cls}`}
                      >
                        <span className={`text-[17px] font-bold ${!free ? "line-through" : ""}`}>{pad(h)}</span>
                        {now !== undefined && !blockedToday && h >= notBefore && (
                          <span className={`text-[11px] font-semibold ${on ? "" : free ? "text-white/75" : ""}`}>{!free ? g.full : n === 1 ? g.oneFree : fmt(g.freeCarts, { n })}</span>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
        <div aria-hidden className="-mt-1 flex items-center gap-3.5 text-[11px] text-white/80">
          <Legend className="bg-sg-signal">{t.simulator.legendSelected}</Legend>
          <Legend className="border border-warn">{g.legendFew}</Legend>
          <Legend className="bg-white/10">{g.legendFull}</Legend>
        </div>

        {kind === "golfbil" && <RefreshmentPicker items={DEMO_REFRESHMENTS} basket={basket} onChange={setBasket} />}

        <SectionHeader title={g.included} size={18} className="mt-1" />
        <GlassCard as="section" className="flex flex-col gap-3 p-3.5">
          {g.steps.map((step, i) => (
            <div key={step.title} className="flex items-start gap-3">
              <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-sg-signal/18 text-[13px] font-bold text-sg-signal-soft">{i + 1}</span>
              <span className="flex flex-col">
                <b className="text-[15px] font-semibold">{step.title}</b>
                <span className="text-[12px] text-white/80">{fmt(step.sub, { min: V.codeOpensMin })}</span>
              </span>
            </div>
          ))}
        </GlassCard>
        <p className="text-[12px] leading-relaxed text-white/80">{g.terms}</p>
      </main>

      <StickyActionBar
        summary={
          <>
            <span className="truncate text-[12px] text-white/80">
              {selHour === null ? " " : fmt(extrasCount ? g.summaryExtras : g.summary, { day: dayLabel, time: pad(selHour), holes: fmt(g.holes, { n: round.holes }), n: extrasCount })}
            </span>
            <b className="text-[20px] font-bold">{formatKr(round.priceNok + extrasNok)}</b>
          </>
        }
        action={
          <button
            type="button"
            onClick={book}
            disabled={busy || selHour === null || session === undefined}
            className="inline-flex min-h-[54px] flex-none items-center rounded-full bg-sg-signal px-6 text-[16px] font-bold text-sg-green-deep transition active:scale-[0.97] disabled:opacity-60"
          >
            {selHour === null ? g.slots : fmt(g.bookAt, { time: pad(selHour) })}
          </button>
        }
      />
    </Screen>
  );
}
