"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { formatKr } from "@/lib/format";
import { useOfferAccess } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_OFFERS, discountPercent, type OfferId } from "@/lib/preview/demoData";
import { useClub } from "./ClubContext";
import { MembersOnlyCard } from "./MembersOnlyCard";
import { MODULE_ICON } from "./moduleLinks";
import { Screen } from "./Screen";

/**
 * Betaling for klippekort og pakker: `/butikk/kjop?tilbud=rangekort` (flere med komma, fra handlekurven).
 * «Kjøp kortet» på rangekortet og «Betal med Vipps» i butikken kommer rett hit. Viser hva man kjøper, hva man
 * sparer og «Betal med Vipps»; etterpå at kjøpet er godkjent. Bare medlemmer i klubben kan betale.
 * FORHÅNDSVISNING MED DEMODATA: Vipps er ikke koblet på (fase 3), og kjøpet lagres ikke.
 */
export function OfferCheckoutPage() {
  const club = useClub();
  const t = useT();
  const c = t.checkout;
  const params = useSearchParams();
  const access = useOfferAccess(club.slug);
  const [phase, setPhase] = useState<"review" | "paying" | "done">("review");
  useStatusBar("--ck-bg", "light");

  const ids = (params.get("tilbud") ?? "").split(",").filter((id): id is OfferId => id in DEMO_OFFERS);
  const offers = ids.map((id) => DEMO_OFFERS[id]);
  const total = offers.reduce((s, o) => s + o.priceNok, 0);
  const saved = offers.reduce((s, o) => s + o.wasNok - o.priceNok, 0);
  const fromRange = params.get("fra") === "baller";
  const back = fromRange ? `/${club.slug}/baller` : `/${club.slug}/butikk`;
  const member = access === "member";
  const hasRange = ids.includes("rangekort") || ids.includes("sesongrange");

  const pay = () => {
    setPhase("paying");
    window.setTimeout(() => setPhase("done"), 1200);
  };

  if (phase === "done") {
    return (
      <Screen image={club.images.ballmaskin}>
        <div className="flex items-center justify-end px-4" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
          <DemoBadge tone="onPhoto" />
        </div>
        <main className="mt-6 flex flex-col gap-3.5 px-4">
          <span className="grid h-[72px] w-[72px] place-items-center self-center rounded-full bg-sg-signal text-sg-green-deep shadow-sg-check">
            <IconCheck size={34} strokeWidth={2.8} />
          </span>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="m-0 text-[32px] font-bold headline">{c.doneTitle}</h1>
            <span className="text-[14px] text-muted">
              {offers.length === 1 ? fmt(c.doneOne, { name: t.offers.items[ids[0] as OfferId].name }) : fmt(c.doneMany, { n: offers.length })}
            </span>
            <span className="text-[13px] text-muted">{fmt(c.paid, { sum: formatKr(total) })}</span>
          </div>
          {hasRange && <p className="m-0 text-center text-[13px] text-white/80">{c.rangeNext}</p>}
          <div className="mt-2 flex flex-col gap-2.5">
            {hasRange && club.features.modules.ballmaskin && (
              <PillLink href={`/${club.slug}/baller`} variant="green" size="lg" className="w-full">
                {c.toRange}
              </PillLink>
            )}
            <PillLink href={`/${club.slug}/butikk`} variant="glass" className="w-full">
              {c.toShop}
            </PillLink>
            <PillLink href={`/${club.slug}`} variant="glass" className="w-full">
              {c.home}
            </PillLink>
          </div>
        </main>
      </Screen>
    );
  }

  return (
    <Screen image={club.images.ballmaskin} bottom="sticky">
      <div className="flex items-center justify-between px-4" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
        <BackButton href={back} />
        <DemoBadge tone="onPhoto" />
      </div>
      <header className="mt-3 px-[18px]">
        <h1 className="m-0 text-[38px] leading-none font-bold headline">{c.title}</h1>
        <p className="mt-1 text-[14px] text-muted">{c.sub}</p>
      </header>
      <main className="mt-5 flex flex-col gap-3 px-4">
        {offers.length === 0 && <p className="text-[14px] text-muted">{c.notFound}</p>}
        {access !== undefined && !member && offers.length > 0 && <MembersOnlyCard access={access} />}
        {offers.length > 0 && (
          <GlassCard as="ul" className="flex flex-col px-3.5">
            {offers.map((o, i) => {
              const item = t.offers.items[o.id];
              return (
                <li key={o.id} className={`flex items-center gap-3 py-3 ${i === offers.length - 1 ? "" : "border-b border-divider"}`}>
                  <ClubPhoto src={club.images[o.image]} icon={MODULE_ICON[o.image]} className="block h-14 w-14 flex-none rounded-[14px]" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="text-[15px] font-semibold">{item.name}</b>
                    <span className="text-[12px] text-muted">{item.sub}</span>
                  </span>
                  <span className="flex flex-none flex-col items-end gap-1">
                    <b className="text-[15px] font-bold tabular">{formatKr(o.priceNok)}</b>
                    <Chip tone="gold" className="!normal-case">{fmt(t.offers.discount, { n: discountPercent(o) })}</Chip>
                  </span>
                </li>
              );
            })}
          </GlassCard>
        )}
        {offers.length > 0 && (
          <GlassCard className="flex flex-col gap-2 p-4 text-[14px]">
            <span className="flex justify-between">
              <span className="text-muted">{fmt(c.memberPrice, { club: club.shortName })}</span>
              <s className="text-muted tabular">{formatKr(total + saved)}</s>
            </span>
            <span className="flex justify-between text-gold-text">
              <span>{fmt(c.saved, { sum: formatKr(saved) })}</span>
              <b className="tabular">−{formatKr(saved)}</b>
            </span>
            <span className="flex justify-between border-t border-divider pt-2 text-[16px]">
              <b className="font-semibold">{c.total}</b>
              <b className="font-bold tabular">{formatKr(total)}</b>
            </span>
          </GlassCard>
        )}
        <p className="text-[12px] leading-relaxed text-white/80">{c.terms}</p>
      </main>
      {offers.length > 0 && (
        <StickyActionBar
          summary={
            <>
              <span className="truncate text-[12px] text-white/80">{c.total}</span>
              <b className="text-[20px] font-bold tabular">{formatKr(total)}</b>
            </>
          }
          action={
            <PillButton variant="vipps" size="lg" onClick={pay} disabled={!member || phase === "paying"}>
              {phase === "paying" ? c.paying : c.pay}
            </PillButton>
          }
        />
      )}
    </Screen>
  );
}
