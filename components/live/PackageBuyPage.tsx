"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillLink } from "@/components/ui/PillButton";
import type { PackageShop, ShopPackage } from "@/lib/domain/packages";
import { formatIsoDay, formatPrice } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { contentLines, termLines } from "./Packages";
import { LivePage, LoadGate, OrderBar, useLoad, usePay } from "./parts";

/** Siste steg før betaling: hva man får, retten til å angre, og et tydelig ja til å bruke pakken med en gang. Uten det jaet selges den ikke. */
export function PackageBuyPage() {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const s = useT().live.pakker;
  const id = useSearchParams().get("id");
  const [shop, reload] = useLoad(slug, () => getServices().account.packages(slug));
  return (
    <LivePage title={s.checkout} lead={club.name} back={`/${club.slug}/butikk`}>
      <LoadGate of={shop} retry={reload}>
        {(data) => {
          const pack = data.packages.find((p) => p.id === id);
          return pack && pack.state === "ok" && data.payable && data.regretUntil ? (
            <Buy pack={pack} until={data.regretUntil} seller={data.seller} onTried={reload} />
          ) : (
            <GlassCard className="flex flex-col items-start gap-3 p-4">
              <p className="m-0 text-[14px]">{s.gone}</p>
              <PillLink href={`/${club.slug}/butikk`}>{s.toShop}</PillLink>
            </GlassCard>
          );
        }}
      </LoadGate>
    </LivePage>
  );
}

function Buy({ pack: p, until, seller, onTried }: { pack: ShopPackage; until: string; seller: PackageShop["seller"]; onTried: () => void }) {
  const club = useClub();
  const t = useT();
  const s = t.live.pakker;
  const [startNow, setStartNow] = useState(false);
  const { pay, busy, error, sheet } = usePay();
  const buy = async () => {
    await pay((back) => getServices().portal.payPackage(club.syntriq!.slug, p, startNow, back));
    onTried();
  };
  const right = s.right;
  return (
    <>
      <GlassCard as="section" className="flex flex-col gap-3 p-4">
        <h2 className="m-0 text-[22px] leading-tight font-bold">{p.name}</h2>
        <ul aria-label={s.youGet} className="m-0 flex list-none flex-col gap-2 p-0">
          {contentLines(p, t).map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2.5 text-[15px]"><Icon size={20} />{text}</li>
          ))}
        </ul>
        <p className="m-0 border-t border-divider pt-3 text-[13px] text-muted">{[...termLines(p, t), fmt(s.seller, { name: seller.name || club.name })].join(" ")}</p>
      </GlassCard>
      <GlassCard as="section" className="flex flex-col gap-2 p-4 text-[14px]">
        <h2 className="m-0 text-[17px] font-semibold">{right.title}</h2>
        <p className="m-0">{fmt(right.until, { date: formatIsoDay(until) })}</p>
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
          <li>{right.unused}</li>
          <li>{right.used}</li>
          <li>{right.after}</li>
        </ul>
        <Link href={`/${club.slug}/butikk/angrerett`} className="self-start py-2 font-semibold underline underline-offset-4">{right.form}</Link>
      </GlassCard>
      <label className="glass flex cursor-pointer items-center gap-3 rounded-[22px] p-4 text-[15px]">
        <input type="checkbox" checked={startNow} onChange={(e) => setStartNow(e.target.checked)} className="h-6 w-6 flex-none accent-sg-signal" />
        {s.startNow}
      </label>
      <OrderBar summary={formatPrice(p.priceNok)} sub={startNow ? s.total : s.tickFirst} label={s.order} disabled={!startNow} busy={busy} error={error} onClick={buy} />
      {sheet}
    </>
  );
}
