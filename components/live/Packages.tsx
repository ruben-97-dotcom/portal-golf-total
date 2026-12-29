"use client";
import Link from "next/link";
import { useClub } from "@/components/club/ClubContext";
import { GoldCardArt } from "@/components/club/GoldCardArt";
import { WalletRow } from "@/components/wallet/WalletCard";
import { GoldOfferCard } from "@/components/ui/GoldOfferCard";
import { IconBalls, IconCoach, IconScreen } from "@/components/ui/icons";
import { PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { validFor, type PackageContents, type PackageShop, type ShopPackage } from "@/lib/domain/packages";
import { formatIsoDay, formatPrice } from "@/lib/format";
import { useAccount } from "@/lib/hooks/useServices";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { minutesText } from "@/lib/duration";
import { usableWhen } from "@/lib/usableWhen";
import { useProviders } from "./AccountParts";

/** Innholdet, én linje per ting. */
export function contentLines(p: PackageContents, t: Dictionary) {
  const s = t.live.pakker;
  return [
    ...(p.buckets > 0 ? [{ icon: IconBalls, text: fmt(p.buckets === 1 ? s.bucket : s.buckets, { n: p.buckets, name: p.bucketName }).replace(" ()", "") }] : []),
    ...(p.simulatorMin > 0 ? [{ icon: IconScreen, text: fmt(s.simulator, { time: minutesText(p.simulatorMin, t) }) }] : []),
    ...(p.lessonMin > 0 ? [{ icon: IconCoach, text: fmt(s.lesson, { time: minutesText(p.lessonMin, t) }) }] : []),
  ];
}

/** Hvor lenge pakken varer, og når timene kan brukes. */
export function termLines(p: ShopPackage, t: Dictionary): string[] {
  const valid = validFor(p.validDays);
  return [fmt(valid.unit === "months" ? t.live.pakker.validMonths : t.live.pakker.validDays, { n: valid.n }), usableWhen(p, t)].filter((x): x is string => !!x);
}

/** Pakkene i butikken: de klubben selger, og en vei til lommeboka for den som har noe der. Bare medlemmer klubben har bekreftet, ser og kan kjøpe dem. */
export function Packages({ shop }: { shop: PackageShop }) {
  const club = useClub();
  const s = useT().live.pakker;
  if (!shop.on) return null;
  const { member, payable, count, packages } = shop;
  return (
    <>
      <WalletRow filled />
      {member ? (
        packages.length > 0 && (
          <section className="flex flex-col gap-2">
            <SectionHeader title={s.title} aside={s.membersOnly} className="mt-1" />
            {/* Flere pakker blas sidelengs, så maten og varene under ikke havner langt nede. Plassen øverst er til gullkortet som stikker opp. */}
            <ul className={`no-scrollbar m-0 flex list-none gap-3 -mt-4 pt-[54px] ${packages.length > 1 ? "-mx-4 snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-1" : ""}`}>
              {packages.map((p) => (
                <li key={p.id} className={`flex snap-start flex-col gap-2 ${packages.length > 1 ? "w-[86%] max-w-[360px] flex-none max-[359px]:w-full" : "w-full"}`}>
                  <PackageCard pack={p} payable={payable} />
                </li>
              ))}
            </ul>
            <p className="m-0 px-1 text-[13px] text-muted">{s.regret} <Link href={`/${club.slug}/butikk/angrerett`} className="inline-block py-1 underline underline-offset-4">{s.regretMore}</Link></p>
          </section>
        )
      ) : (
        count > 0 && <MembersTeaser count={count} />
      )}
    </>
  );
}

function PackageCard({ pack: p, payable }: { pack: ShopPackage; payable: boolean }) {
  const club = useClub();
  const t = useT();
  const s = t.live.pakker;
  const notes = [...termLines(p, t), ...(p.saleEnds ? [fmt(s.saleEnds, { date: formatIsoDay(p.saleEnds) })] : [])];
  return (
    <>
      <GoldOfferCard
        className="flex-1"
        card={<GoldCardArt club={club} label={s.card} balls={p.buckets > 0} />}
        kicker={p.ordinaryNok ? fmt(s.save, { n: formatPrice(p.ordinaryNok - p.priceNok) }) : s.membersOnly}
        title={p.name}
        text={p.text}
        perks={contentLines(p, t).map((l) => l.text)}
        note={notes}
        price={formatPrice(p.priceNok)}
        was={p.ordinaryNok ? formatPrice(p.ordinaryNok) : undefined}
        wasLabel={s.ordinary}
        action={p.state !== "ok" ? <span className="text-right text-[14px] font-bold text-gold-text">{p.state === "max" ? s.max : s.soldOut}</span> : payable && <PillLink variant="gold" href={`/${club.slug}/butikk/pakke?id=${p.id}`} label={fmt(s.buyName, { name: p.name })}>{s.buy}</PillLink>}
      />
      {!payable && p.state === "ok" && <p className="m-0 px-1 text-[13px] text-muted">{s.notPayable}</p>}
    </>
  );
}

function MembersTeaser({ count }: { count: number }) {
  const club = useClub();
  const t = useT();
  const s = t.live.pakker;
  const account = useAccount();
  const providers = useProviders();
  const status = account?.memberships[club.syntriq!.slug];
  // Klubber uten innlogging har ingen vei inn til pakkene.
  if (account === undefined || (account === null && !providers?.length)) return null;
  return (
    <section className="bg-gold-card flex flex-col gap-2.5 rounded-[26px] border border-gold-border p-4">
      <h2 className="m-0 text-[18px] leading-tight font-extrabold text-gold-text">{count === 1 ? s.teaserOne : fmt(s.teaser, { n: count })}</h2>
      <p className="m-0 text-[14px]">{account === null ? s.login : s.status[status === "venter" || status === "avslatt" ? status : "ingen"]}</p>
      {!status && <PillLink href={`/${club.slug}/logg-inn`} variant="gold" size="sm" className="!min-h-11 self-start">{account === null ? t.live.butikk.memberLoginCta : t.live.butikk.memberChoose}</PillLink>}
    </section>
  );
}
