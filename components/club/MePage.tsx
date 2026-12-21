"use client";
import Link from "next/link";
import { useState, type ComponentType } from "react";
import { SafeGolfLight } from "@/components/brand/SafeGolfLight";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import {
  IconArrowUpRight,
  IconBallsTab,
  IconBell,
  IconCard,
  IconChevronRight,
  IconCourse,
  IconDriver,
  IconShieldPlain,
  IconLock,
  IconLogout,
  IconMinus,
  IconPlus,
  IconReceipt,
  IconScreen,
  IconUser,
} from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { clubPlaceName } from "@/lib/domain/clubs";
import { formatDay, formatKr, formatTime } from "@/lib/format";
import { useAuth, useDriverLength, useNow, useToday } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_MEMBER, getDemoTopUp } from "@/lib/preview/demoData";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { ClubLogo } from "./ClubLogo";
import { CourseStatusCard } from "./CourseStatusCard";
import { MessageList } from "./MessageList";
import { useMyBookings } from "./MyBookingsPage";
import { MODULE_ICON, moduleHref } from "./moduleLinks";
import { PageHeader } from "./PageHeader";
import { Screen } from "./Screen";

const DRIVER_STEP = 5;

/**
 * Meg. Ikke innlogget: hva innlogging gir, «Logg inn med Vipps» og SafeGolf uten innlogging.
 * Innlogget: medlemskortet, saldo på ballmaskinen, kommende bookinger, SafeGolf-klubb, «Spillet mitt» (driverlengden
 * til «Driveren i dag», hjemmeklubb), «Konto» og «Logg ut». For begge: «Klubben» (banestatus, Meld fra, meldinger,
 * om klubben og kreditering av været).
 * DEMODATA: medlemsnummer, HCP og «Aktivt» (lib/preview/demoData.ts) til medlemsregisteret kobles på (fase 8).
 */
export function MePage() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const [busy, setBusy] = useState(false);
  const services = getServices();

  async function signIn() {
    setBusy(true);
    try {
      await services.auth.signInWithVipps(club.slug);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <PageHeader title={t.me.title} sub={session === null ? t.me.guestSub : session ? t.me.sub : " "} right={session ? undefined : null} />
      <main className="flex flex-col gap-3 px-4">
        {session === undefined ? (
          <div className="glass h-[300px] animate-pulse rounded-[26px]" aria-busy />
        ) : session ? (
          <Member />
        ) : (
          <>
            <GlassCard className="flex flex-col gap-4 rounded-[26px] px-4 py-[18px]">
              <h2 className="m-0 text-[22px] leading-tight font-semibold tight">{t.me.guestTitle}</h2>
              <ul className="flex flex-col gap-3">
                {t.me.benefits.map((b, i) => {
                  const Icon = [IconScreen, IconBallsTab, IconUser][i]!;
                  return (
                    <li key={b.title} className="flex items-center gap-3">
                      <span className="grid h-9 w-9 flex-none place-items-center rounded-[12px] bg-glass-soft">
                        <Icon size={18} />
                      </span>
                      <span className="flex flex-col">
                        <span className="text-[15px] font-semibold">{b.title}</span>
                        <span className="text-[12px] text-muted">{b.sub}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <PillButton variant="vipps" size="lg" onClick={signIn} disabled={busy} className="w-full">
                {busy ? t.common.loading : t.me.signIn}
              </PillButton>
              <p className="text-center text-[12px] text-muted">{t.me.guestNote}</p>
            </GlassCard>
            {club.features.safegolf && <SafeGolfRow sub={t.me.safegolfGuest} />}
          </>
        )}

        <section aria-labelledby="klubben" className="mt-3 flex flex-col gap-3">
          <SectionHeader id="klubben" title={t.me.clubSection} />
          <CourseStatusCard />
          <GlassCard className="px-3.5">
            <GlassRow href="/?velg=1" icon={IconCourse} title={t.me.switchClub} sub={club.name} last={!club.features.modules.feilmelding} />
            {club.features.modules.feilmelding && (
              <GlassRow href={moduleHref(club, "feilmelding").href} icon={MODULE_ICON.feilmelding} title={t.modules.feilmelding.title} sub={t.modules.feilmelding.sub} last />
            )}
          </GlassCard>
          <MessageList />
          <AboutClub />
        </section>

      </main>
    </Screen>
  );
}

/** Innlogget: medlemskort, saldo og bookinger, SafeGolf, «Spillet mitt» og «Konto». */
function Member() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const today = useToday(club.slug);
  const now = useNow();
  const driver = useDriverLength();
  const [editDriver, setEditDriver] = useState(false);
  const [soon, setSoon] = useState<string | null>(null);
  const services = getServices();
  const myBookings = useMyBookings();
  if (!session) return null;
  const p = session.profile;

  const bal = today?.modules.ballmaskin;
  const next = myBookings?.list[0];
  const bookingCount = myBookings?.list.length ?? 0;
  const homeSlug = p.memberships[0] ?? club.slug;
  const homeClub = services.clubs.get(homeSlug);
  const year = now === undefined ? "" : new Date(now).getFullYear();

  const row = (key: string, icon: ComponentType<{ size?: number; strokeWidth?: number }>, title: string, value: string | undefined, sub?: string, last = false) => (
    <GlassRow
      icon={icon}
      title={title}
      sub={soon === key ? fmt(t.me.comingPhase, { phase: key === "notifications" ? 6 : 8 }) : sub}
      value={value}
      onClick={() => setSoon((s) => (s === key ? null : key))}
      expanded={soon === key}
      last={last}
    />
  );

  return (
    <>
      <div className="relative flex flex-col gap-3.5 overflow-hidden rounded-[26px] border border-white/10 p-4" style={{ background: "var(--sg-member)" }}>
        <span aria-hidden className="absolute -top-[50px] -right-10 h-[170px] w-[170px] rounded-full border-[22px] border-white/5" />
        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-2">
            <ClubLogo club={club} size={30} />
            <span className="truncate text-[13px] font-semibold">{club.name}</span>
          </span>
          <span className="flex-none rounded-full bg-sg-signal/18 px-2.5 py-1 text-[11px] font-bold text-sg-signal-soft">{fmt(t.me.active, { year })}</span>
        </div>
        <div className="relative flex items-end justify-between gap-3">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[22px] font-semibold tight">
              {p.firstName} {p.lastName}
            </span>
            <span className="text-[12px] text-sg-text-muted">{fmt(t.me.memberLine, { nr: DEMO_MEMBER.number })}</span>
          </span>
          <span className="flex flex-none flex-col items-end">
            <span className="text-[11px] text-sg-text-muted">{t.me.hcp}</span>
            <span className="text-[26px] leading-none font-semibold">{DEMO_MEMBER.hcp}</span>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {club.features.modules.ballmaskin && (
          <Link href={`/${club.slug}/butikk?vis=range`} className="glass flex flex-col gap-2 rounded-[22px] p-3">
            <span className="text-[12px] text-muted">{t.me.machine}</span>
            <span className="text-[26px] leading-none font-semibold tight">{bal?.kind === "balance" ? formatKr(bal.nok + getDemoTopUp()) : "–"}</span>
            <span className="inline-flex min-h-8 self-start items-center rounded-full bg-white px-4 text-[13px] font-bold text-on-white">{t.range.topUp}</span>
          </Link>
        )}
        <Link href={`/${club.slug}/meg/bookinger`} className="glass flex flex-col gap-2 rounded-[22px] p-3">
          <span className="text-[12px] text-muted">{t.me.upcoming}</span>
          <span className="text-[26px] leading-none font-semibold tight">{bookingCount ? fmt(t.me.bookings, { n: bookingCount }) : t.me.noBookings}</span>
          {next && now !== undefined && (
            <span className="flex flex-col">
              <span className="truncate text-[12px] text-sg-signal-soft">
                {fmt(t.me.nextLine, { day: formatDay(next.startsAt, now, t.common), time: formatTime(next.startsAt), what: t.home.cards[next.module] })}
              </span>
              {next.code && (
                <span className="text-[12px] text-muted">
                  {t.home.booking.code} <b className="font-bold tracking-[0.08em] text-white tabular">{next.code}</b>
                </span>
              )}
            </span>
          )}
        </Link>
      </div>

      {club.features.safegolf && <SafeGolfRow sub={t.me.safegolfMember} />}

      <SectionHeader title={t.me.myGame} className="mt-1.5" />
      <GlassCard className="px-3.5">
        <GlassRow
          icon={IconDriver}
          title={t.me.driver}
          sub={t.me.driverSub}
          value={driver === undefined ? "" : fmt(t.ballflight.meters, { n: driver })}
          onClick={() => setEditDriver((v) => !v)}
          expanded={editDriver}
        />
        {editDriver && driver !== undefined && (
          <div className="flex items-center justify-center gap-4 border-b border-divider py-3">
            <button type="button" aria-label={t.me.driverShorter} onClick={() => services.preferences.setDriverLength(driver - DRIVER_STEP)} className="grid h-11 w-11 place-items-center rounded-full bg-white/12">
              <IconMinus size={16} />
            </button>
            <span className="w-20 text-center text-[22px] font-semibold tabular" aria-live="polite">{fmt(t.ballflight.meters, { n: driver })}</span>
            <button type="button" aria-label={t.me.driverLonger} onClick={() => services.preferences.setDriverLength(driver + DRIVER_STEP)} className="grid h-11 w-11 place-items-center rounded-full bg-white text-on-white">
              <IconPlus size={16} />
            </button>
          </div>
        )}
        <GlassRow href="/?velg=1" icon={IconShieldPlain} title={t.me.homeClub} value={homeClub ? clubPlaceName(homeClub) : undefined} last />
      </GlassCard>

      <SectionHeader title={t.me.account} className="mt-1.5" />
      <GlassCard className="px-3.5">
        {row("notifications", IconBell, t.me.notifications, t.me.on, t.me.notificationsSub)}
        {row("payment", IconCard, t.me.payment, t.me.vipps)}
        {row("receipts", IconReceipt, t.me.receipts, undefined)}
        {row("privacy", IconLock, t.me.privacy, undefined, undefined, true)}
      </GlassCard>
      <button
        type="button"
        onClick={() => services.auth.signOut()}
        className="glass flex min-h-[50px] items-center justify-center gap-2 rounded-[18px] text-[15px] font-semibold text-headwind"
      >
        <IconLogout size={18} strokeWidth={1.9} />
        {t.me.signOut}
      </button>
    </>
  );
}

/** SafeGolf-raden i SafeGolf sitt uttrykk (Sora, mørkegrønt). Bare SafeGolf-klubber. */
export function SafeGolfRow({ sub }: { sub: string }) {
  const club = useClub();
  const t = useT();
  return (
    <Link href={`/${club.slug}/safegolf`} className="flex items-center gap-3 rounded-[22px] border border-white/8 bg-sg-glass-soft px-3.5 py-3 font-sora">
      <span className="grid h-[38px] w-[38px] flex-none place-items-center rounded-[12px] bg-sg-green-deep">
        <SafeGolfLight height={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[14px] font-bold">{t.club.safegolfClub}</span>
        <span className="text-[12px] text-sg-text-muted">{sub}</span>
      </span>
      <IconChevronRight size={16} className="flex-none text-white/50" />
    </Link>
  );
}

/** Om klubben: adresse, nettsiden og kreditering av været (Yr). */
export function AboutClub() {
  const club = useClub();
  const t = useT();
  const address = [club.address.street, [club.address.postalCode, club.address.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return (
    <GlassCard className="p-4">
      <h3 className="label">{t.home.aboutClub}</h3>
      <p className="mt-2 text-[17px] font-semibold">{club.name}</p>
      <p className="mt-0.5 text-[14px] text-muted">{address}</p>
      <a href={club.website} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex h-11 items-center gap-1.5 font-semibold text-sg-signal-soft">
        {t.club.website}
        <IconArrowUpRight size={18} />
      </a>
      <p className="text-[12px] text-muted">{t.weather.credit}</p>
    </GlassCard>
  );
}
