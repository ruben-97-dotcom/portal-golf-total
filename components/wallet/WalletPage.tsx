"use client";
import type { ComponentType } from "react";
import { useClub } from "@/components/club/ClubContext";
import { LivePage, Note } from "@/components/live/parts";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconBalls, IconCoach, IconScreen } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { endsSoon, itemsOf, sum, type Wallet, type WalletItem, type WalletKind } from "@/lib/domain/wallet";
import { minutesText } from "@/lib/duration";
import { formatLongDate } from "@/lib/format";
import { useAccount, useNow, useWallet } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { Lots } from "./Lots";
import { BoughtPacks, Refunds } from "./PackRefunds";
import { WalletBuckets } from "./WalletBuckets";
import { bucketsText } from "./WalletCard";

/** Meg → Lommebok: alt man har til gode i klubben, når det går ut, og hva som er brukt. */
export function WalletPage() {
  const club = useClub();
  const t = useT();
  const s = t.live.lommebok;
  const account = useAccount();
  const wallet = useWallet(club, true);
  return (
    <LivePage title={s.title} lead={fmt(s.lead, { club: club.name })} back={`/${club.slug}/meg`} bottom="nav">
      {account === null && club.test ? (
        <GlassCard className="flex flex-col items-start gap-3 p-4">
          <p className="m-0 text-[14px]">{s.signIn}</p>
          <PillLink href={`/${club.slug}/logg-inn`}>{t.live.butikk.memberLoginCta}</PillLink>
        </GlassCard>
      ) : !wallet ? (
        <div className="glass h-[180px] animate-pulse rounded-[22px]" aria-busy aria-label={t.live.loading} />
      ) : wallet.state === "off" ? (
        <Note>{fmt(s.off, { club: club.name })}</Note>
      ) : wallet.state === "error" ? (
        <GlassCard className="flex flex-col items-start gap-3 p-4">
          <p role="alert" className="m-0 text-[14px]">{t.live.offline}</p>
          <PillButton size="sm" onClick={() => void getServices().wallet.load(club.syntriq!.slug, true)}>{t.live.retry}</PillButton>
        </GlassCard>
      ) : (
        <Filled wallet={wallet.data} />
      )}
    </LivePage>
  );
}

function Filled({ wallet: w }: { wallet: Wallet }) {
  const club = useClub();
  const t = useT();
  const s = t.live.lommebok;
  const [balls, simulator, lesson] = [itemsOf(w, "balls"), itemsOf(w, "simulator"), itemsOf(w, "lesson")];
  const empty = w.items.length === 0 && w.codes.length === 0 && !w.refunds.some((r) => r.state === "asked");
  return (
    <>
      <Refunds refunds={w.refunds} />
      {empty ? (
        <GlassCard className="flex flex-col items-start gap-1 p-4">
          <b className="text-[17px] font-semibold">{s.empty.title}</b>
          <p className="m-0 mb-2 text-[14px] text-muted">{s.empty.text}</p>
          <PillLink href={`/${club.slug}/butikk`}>{s.empty.shop}</PillLink>
        </GlassCard>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Total icon={IconBalls} kind="balls" items={balls} />
            <Total icon={IconScreen} kind="simulator" items={simulator} />
            <Total icon={IconCoach} kind="lesson" items={lesson} />
          </div>
          <EndsSoon items={w.items} />
        </>
      )}
      {(balls.length > 0 || w.codes.length > 0) && (
        <>
          <SectionHeader title={s.kinds.balls} className="mt-2" />
          <WalletBuckets wallet={w} details />
        </>
      )}
      <Time kind="simulator" items={simulator} />
      <Time kind="lesson" items={lesson} />
      {w.items.some((i) => i.free) && w.items.some((i) => !i.free) && <p className="m-0 px-1 text-[13px] text-muted">{s.freeFirst}</p>}
      <BoughtPacks wallet={w} />
      {w.used.length > 0 && (
        <>
          <SectionHeader title={s.used} className="mt-2" />
          <GlassCard as="ul" className="m-0 flex list-none flex-col px-4 py-1">
            {w.used.map((u, i) => (
              <li key={`${u.at}-${i}`} className="flex items-center justify-between gap-3 border-b border-divider py-2.5 last:border-b-0">
                <span className="flex min-w-0 flex-col">
                  <span className="text-[15px]">{u.kind === "balls" ? fmt(s.usedBuckets, { name: u.title }) : u.title}</span>
                  <span className="text-[13px] text-muted">{formatLongDate(u.at)}</span>
                </span>
                <span className="flex-none text-[13px] text-muted">{u.kind === "balls" ? bucketsText(u.amount, t) : minutesText(u.amount, t)}</span>
              </li>
            ))}
          </GlassCard>
        </>
      )}
    </>
  );
}

/** Tallet man ser etter, stort. */
function Total({ icon: Icon, kind, items }: { icon: ComponentType<{ size?: number }>; kind: WalletKind; items: readonly WalletItem[] }) {
  const t = useT();
  const s = t.live.lommebok;
  const n = sum(items);
  const [h, m] = [Math.floor(n / 60), n % 60];
  // Timer der det går opp. Ellers «1:30», så tallet får plass.
  const [big, unit] = kind === "balls" ? [String(n), n === 1 ? s.units.bucket : s.units.buckets] : n > 0 && h === 0 ? [String(m), s.units.min] : [m ? `${h}:${String(m).padStart(2, "0")}` : String(h), n === 60 ? s.units.hour : s.units.hours];
  return (
    <GlassCard className={`flex min-w-0 flex-col items-center gap-1 px-1 py-4 text-center ${n === 0 ? "opacity-60" : ""}`} aria-label={`${s.kinds[kind]}: ${kind === "balls" ? bucketsText(n, t) : n ? minutesText(n, t) : `0 ${s.units.hours}`}`} role="group">
      <Icon size={24} />
      <b className="text-[34px] leading-none font-bold tabular">{big}</b>
      <span className="text-[13px]">{unit}</span>
      <span className="text-[12px] text-muted">{s.kinds[kind]}</span>
    </GlassCard>
  );
}

function EndsSoon({ items }: { items: readonly WalletItem[] }) {
  const t = useT();
  const s = t.live.lommebok;
  const now = useNow();
  if (now === undefined) return null;
  const soon = items.filter((i) => endsSoon(i.expiresAt, now)).sort((a, b) => a.expiresAt - b.expiresAt);
  if (soon.length === 0) return null;
  const what = (i: WalletItem) => (i.kind === "balls" ? bucketsText(i.left, t) : fmt(i.kind === "simulator" ? s.simulatorLine : s.lessonLine, { time: minutesText(i.left, t) }));
  return (
    <section className="bg-gold-card flex flex-col gap-0.5 rounded-[22px] border border-gold-border px-4 py-3">
      <h2 className="m-0 text-[15px] font-bold text-gold-text">{s.soon.title}</h2>
      {soon.slice(0, 3).map((i) => <span key={i.id} className="text-[14px]">{fmt(s.soon.line, { what: what(i), date: formatLongDate(i.expiresAt - 1) })}</span>)}
      {soon.length > 3 && <span className="text-[13px] text-muted">{fmt(s.soon.more, { n: soon.length - 3 })}</span>}
    </section>
  );
}

function Time({ kind, items }: { kind: "simulator" | "lesson"; items: readonly WalletItem[] }) {
  const club = useClub();
  const t = useT();
  const s = t.live.lommebok;
  if (items.length === 0) return null;
  return (
    <>
      <SectionHeader title={s.kinds[kind]} className="mt-2" />
      <GlassCard as="article" className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <b className="text-[17px] font-semibold">{minutesText(sum(items), t)}</b>
          <PillLink href={`/${club.slug}/book/${kind === "lesson" ? "protime" : "simulator"}`} variant="green" label={`${t.live.book} ${s.kinds[kind].toLowerCase()}`}>{t.live.book}</PillLink>
        </div>
        <Lots items={items} />
      </GlassCard>
    </>
  );
}
