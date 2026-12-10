"use client";
import { useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GoldOfferCard } from "@/components/ui/GoldOfferCard";
import { IconBucket } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { formatKr } from "@/lib/format";
import { isMember } from "@/lib/domain/membership";
import { useAuth, useToday } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_OFFERS, DEMO_RANGE, discountPercent, RANGEKORT_PER_BUCKET, type BucketId } from "@/lib/preview/demoData";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";
import { GoldCardArt } from "./GoldCardArt";
import { MembersOnlyBadge } from "./MembersOnlyCard";
import { MODULE_ICON } from "./moduleLinks";
import { Screen } from "./Screen";

/**
 * Rangeballer: saldo på ballkortet, velg halv eller full bøtte, rangekortet i gull, og «Hent bøtte» i den faste
 * linja nederst (ingen bunnmeny). Saldoen kommer fra TodayService (krever innlogging). Er saldoen for lav, eller
 * ingen er logget inn, blir knappen «Betal med Vipps».
 * FORHÅNDSVISNING MED DEMODATA: bøtter, priser, «Maskinen er klar» og rangekortet (lib/preview/demoData.ts).
 * Ingenting trekkes eller lagres; ballmaskinen kobles på i fase 4.
 */
export function RangePage() {
  const club = useClub();
  const t = useT();
  const session = useAuth();
  const today = useToday(club.slug);
  useStatusBar("--ck-bg", "light");
  const [size, setSize] = useState<BucketId>("full");
  const [fetched, setFetched] = useState(false);
  const [busy, setBusy] = useState(false);
  const r = t.range;

  const bucket = DEMO_RANGE.buckets.find((b) => b.id === size)!;
  const bal = today?.modules.ballmaskin;
  const balance = session && bal?.kind === "balance" ? bal.nok : null;
  const enough = balance !== null && balance >= bucket.priceNok;
  const fullPrice = DEMO_RANGE.buckets.find((b) => b.id === "full")!.priceNok;
  const sizeName = size === "half" ? r.half : r.full;
  const offer = DEMO_OFFERS.rangekort;
  const member = !!session && isMember(session, club.slug);

  async function signIn() {
    setBusy(true);
    try {
      await getServices().auth.signInWithVipps(club.slug);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen bottom="sticky" background={false}>
      <div className="relative h-[180px]">
        <ClubPhoto src={club.images.ballmaskin} icon={MODULE_ICON.ballmaskin} className="absolute inset-0 h-full w-full" position="center 60%" iconSize={40} />
        <div aria-hidden className="absolute inset-0" style={{ background: "var(--ck-hero-overlay)" }} />
        <div className="absolute inset-x-4 flex items-center justify-between" style={{ top: "calc(16px + env(safe-area-inset-top))" }}>
          <BackButton href={`/${club.slug}`} />
          <DemoBadge tone="onPhoto" />
        </div>
        <div className="photo-text absolute right-[18px] bottom-3.5 left-[18px] flex flex-col gap-1.5">
          <span className="flex gap-1.5">
            {DEMO_RANGE.machineReady && <Chip tone="green">{r.ready}</Chip>}
            <Chip>{fmt(r.mats, { n: DEMO_RANGE.mats })}</Chip>
          </span>
          <h1 className="m-0 text-[36px] leading-none font-bold headline">{r.title}</h1>
          <span className="text-[13px] text-muted">{r.sub}</span>
        </div>
      </div>

      <main className="mt-3 flex flex-col gap-3 px-4">
        <div className="flex items-center gap-3 rounded-[20px] border border-white/8 bg-sg-glass-soft px-3.5 py-3">
          {balance !== null ? (
            <>
              <span className="flex flex-1 flex-col">
                <span className="text-[12px] text-sg-text-muted">{r.balance}</span>
                <span className="inline-flex items-baseline gap-1.5">
                  <b className="text-[26px] font-bold">{formatKr(balance)}</b>
                  <span className="text-[13px] text-sg-text-muted">{fmt(r.buckets, { n: Math.floor(balance / fullPrice) })}</span>
                </span>
              </span>
              <a href={`/${club.slug}/butikk`} className="glass inline-flex min-h-11 flex-none items-center rounded-full px-4 text-[13px] font-bold">
                {r.topUp}
              </a>
            </>
          ) : (
            <>
              <span className="flex flex-1 flex-col">
                <span className="text-[12px] text-sg-text-muted">{r.balance}</span>
                <b className="text-[16px] font-semibold">{r.signInBalance}</b>
              </span>
              <PillButton variant="glass" size="md" onClick={signIn} disabled={busy || session === undefined} className="!text-[13px]">
                {t.common.signIn}
              </PillButton>
            </>
          )}
        </div>

        <SectionHeader title={r.pickSize} size={17} className="mt-1" />
        <div role="radiogroup" aria-label={r.pickSize} className="grid grid-cols-2 gap-2.5">
          {DEMO_RANGE.buckets.map((b) => {
            const on = b.id === size;
            return (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setSize(b.id);
                  setFetched(false);
                }}
                className={`relative flex flex-col gap-2 rounded-[22px] p-3 text-left ${on ? "border-[1.5px] border-sg-signal bg-sg-signal-tint" : "glass"}`}
              >
                <span className={`absolute top-3 right-3 grid h-[22px] w-[22px] place-items-center rounded-full border-2 ${on ? "border-sg-signal" : "border-white/35"}`}>
                  {on && <span className="h-2.5 w-2.5 rounded-full bg-sg-signal" />}
                </span>
                <IconBucket size={64} full={b.id === "full"} />
                <span className="flex flex-col">
                  <b className="text-[17px] font-bold">{b.id === "half" ? r.half : r.full}</b>
                  <span className="text-[12px] text-muted">{fmt(r.balls, { n: b.balls })}</span>
                </span>
                <span className="flex items-baseline justify-between">
                  <b className="text-[22px] font-bold">{formatKr(b.priceNok)}</b>
                  <span className="text-[11px] text-muted">{fmt(r.perBall, { price: formatKr(b.priceNok / b.balls, b.priceNok % b.balls ? 2 : 0) })}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Rangekortet vises for alle, men bare medlemmer i klubben kan kjøpe det («Medlemspris», «Kun medlemmer»). */}
        <SectionHeader title={r.pays} size={17} className="mt-1" />
        <GoldOfferCard
          className="mt-[30px]"
          card={<GoldCardArt club={club} label={t.offers.rangeCard} />}
          kicker={member ? fmt(t.offers.save, { n: discountPercent(offer) }) : `${t.membersOnly.memberPrice} · ${fmt(t.offers.save, { n: discountPercent(offer) })}`}
          title={t.offers.rangeTitle}
          perks={t.offers.rangePerks.map((p) => fmt(p, { bucket: formatKr(RANGEKORT_PER_BUCKET) }))}
          price={formatKr(offer.priceNok)}
          was={formatKr(offer.wasNok)}
          action={
            !member ? (
              <MembersOnlyBadge href={`/${club.slug}/butikk`} />
            ) : (
            <a href={`/${club.slug}/butikk`} className="bg-gold inline-flex min-h-[46px] items-center rounded-full px-5 text-[15px] font-extrabold text-gold-ink">
              {t.offers.buyCard}
            </a>
            )
          }
        />
      </main>

      <StickyActionBar
        summary={
          fetched ? (
            <span className="text-[13px] font-semibold text-sg-signal-soft">{r.coming}</span>
          ) : (
            <>
              <span className="truncate text-[12px] text-muted">{fmt(enough ? r.summary : r.summaryVipps, { size: sizeName })}</span>
              <span className="inline-flex items-baseline gap-2">
                <b className="text-[20px] font-bold">{formatKr(bucket.priceNok)}</b>
                {enough && <span className="text-[12px] text-muted">{fmt(r.left, { price: formatKr((balance ?? 0) - bucket.priceNok) })}</span>}
              </span>
            </>
          )
        }
        action={
          <button
            type="button"
            disabled={fetched || busy || session === undefined}
            onClick={async () => {
              if (!enough) await signIn();
              setFetched(true);
            }}
            className={`inline-flex min-h-[54px] flex-none items-center rounded-full px-[22px] text-[16px] font-bold transition active:scale-[0.97] disabled:opacity-60 ${enough || fetched ? "bg-sg-signal text-sg-green-deep" : "bg-vipps text-on-vipps"}`}
          >
            {fetched ? r.done : enough ? r.get : t.common.payVipps}
          </button>
        }
      />
    </Screen>
  );
}
