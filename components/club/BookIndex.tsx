"use client";
import Link from "next/link";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { IconArrowRight, IconChevronRight } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { ModuleId } from "@/lib/domain/types";
import { formatKr, formatTime } from "@/lib/format";
import { useOfferAccess, useToday } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_PRICES, SIM10_PER_HOUR } from "@/lib/preview/demoData";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";
import { PageHeader } from "./PageHeader";
import { Screen } from "./Screen";
import { StartTimeRow } from "./StartTimeRow";

type Row = { m: Exclude<ModuleId, "feilmelding" | "startid" | "butikk" | "ballmaskin">; title: string; sub: string; price: number; unit: string };

/**
 * Book: pakkekortet (til Butikk), «Book enkelttimer» som glassrader med bilde, status og pris, startid i GolfBox,
 * og et tips om klippekortet. Prisene er DEMODATA (lib/preview/demoData.ts) til bookingmotoren kommer (fase 2).
 */
export function BookIndex() {
  const club = useClub();
  const t = useT();
  const today = useToday(club.slug);
  const m = club.features.modules;
  const s = today?.modules;
  const r = t.book.rows;

  const rows: Row[] = [];
  if (m.simulator) {
    const sim = s?.simulator;
    rows.push({ m: "simulator", title: t.home.cards.simulator, sub: sim?.kind === "freeFrom" ? fmt(r.simulator, { time: formatTime(sim.at) }) : r.simulatorNoTime, price: DEMO_PRICES.simulatorHour, unit: t.book.perHour });
  }
  if (m.golfbil) {
    const g = s?.golfbil;
    rows.push({ m: "golfbil", title: t.home.cards.golfbil, sub: g?.kind === "freeCount" ? fmt(r.golfbil, { n: g.count }) : r.golfbilNone, price: DEMO_PRICES.golfbilRound, unit: t.book.perRound });
  }
  if (m.scooter) rows.push({ m: "scooter", title: t.home.cards.scooter, sub: r.scooter, price: DEMO_PRICES.scooterRound, unit: t.book.perRound });
  if (m.protime) {
    const lesson = club.proLessons?.[0];
    const first = (club.pros ?? []).map((p) => p.name.split(" ")[0]!);
    const sub = !lesson || !first.length ? r.protime : first.length > 2 ? fmt(r.protimeMany, { min: lesson.min, n: first.length }) : fmt(r.protimePros, { min: lesson.min, names: first.join(` ${t.book.or} `) });
    rows.push({ m: "protime", title: t.home.cards.protime, sub, price: lesson?.priceNok ?? DEMO_PRICES.protimeHour, unit: lesson ? fmt(t.book.perMin, { min: lesson.min }) : t.book.perHour });
  }
  if (m.kurs) {
    const k = s?.kurs;
    rows.push({ m: "kurs", title: t.book.kurs, sub: k?.kind === "seatsLeft" ? fmt(r.kurs, { n: k.count }) : r.kursNone, price: DEMO_PRICES.kurs, unit: t.book.perCourse });
  }
  // Pakker, klippekort og tipset om klipp er bare for medlemmer i klubben.
  const member = useOfferAccess(club.slug) === "member";
  const packageImages = (["simulator", "ballmaskin", "protime"] as const).filter((k) => club.images[k]);

  return (
    <Screen>
      <PageHeader title={t.book.title} sub={t.book.sub} />
      <main className="flex flex-col gap-3 px-4">
        {member && <Link
          href={`/${club.slug}/butikk`}
          className="relative flex flex-col gap-2.5 overflow-hidden rounded-[26px] border border-white/10 p-4 transition active:scale-[0.99]"
          style={{ background: "var(--sg-package)" }}
        >
          <span aria-hidden className="absolute -top-10 -right-[30px] h-[150px] w-[150px] rounded-full border-[20px] border-white/5" />
          <span className="flex items-center justify-between">
            <span className="text-[11px] font-bold tracking-[0.1em] text-sg-signal-soft uppercase">{t.book.packages.kicker}</span>
            <span className="flex">
              {packageImages.map((k, i) => (
                <ClubPhoto key={k} src={club.images[k]} className={`h-[34px] w-[34px] rounded-full border-2 border-sg-green ${i ? "-ml-2.5" : ""}`} />
              ))}
            </span>
          </span>
          <span className="flex flex-col gap-1">
            <b className="text-[22px] leading-tight font-bold">{t.book.packages.title}</b>
            <span className="text-[13px] text-sg-text-muted">{t.book.packages.text}</span>
          </span>
          <span className="mt-1 flex items-center gap-2">
            <span className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-sg-signal px-5 text-[15px] font-bold text-sg-green-deep">{t.book.packages.cta}</span>
            <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-on-white">
              <IconArrowRight size={18} strokeWidth={2.4} />
            </span>
          </span>
        </Link>}

        {rows.length > 0 && (
          <section aria-labelledby="enkelttimer" className="mt-1.5 flex flex-col gap-2.5">
            <SectionHeader id="enkelttimer" title={t.book.single} aside={t.book.allTimes} />
            <ul className="flex flex-col gap-2.5">
              {rows.map((row) => (
                <li key={row.m}>
                  <Link href={moduleHref(club, row.m).href} className="glass flex items-center gap-3 rounded-[22px] py-2 pr-2.5 pl-2 transition active:scale-[0.99]">
                    <ClubPhoto src={club.images[row.m]} icon={MODULE_ICON[row.m]} className="h-14 w-14 flex-none rounded-[16px]" iconSize={22} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[15px] font-semibold">{row.title}</span>
                      <span className="truncate text-[12px] text-muted">{row.sub}</span>
                    </span>
                    <span className="flex flex-none flex-col items-end">
                      <b className="text-[16px] font-bold">{formatKr(row.price)}</b>
                      <span className="text-[11px] text-muted">{row.unit}</span>
                    </span>
                    <IconChevronRight size={16} className="flex-none text-white/50" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {member && m.simulator && (
          <Link href={`/${club.slug}/butikk`} className="flex items-center gap-3 rounded-[18px] border border-sg-signal/40 bg-sg-signal/12 px-3.5 py-2.5 text-[14px]">
            <span className="flex-1">
              {t.book.tip} <b>{fmt(t.book.tipStrong, { price: formatKr(SIM10_PER_HOUR) })}</b>
            </span>
            <span className="flex-none text-[13px] font-bold text-sg-signal-soft">{t.book.tipLink}</span>
          </Link>
        )}

        {club.features.modules.startid && (
          <div className="glass rounded-[22px] px-3.5 py-1">
            <StartTimeRow divider={false} />
          </div>
        )}
      </main>
    </Screen>
  );
}
