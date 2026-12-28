"use client";
import { useClub } from "@/components/club/ClubContext";
import { GoldCardArt } from "@/components/club/GoldCardArt";
import { GlassCard } from "@/components/ui/GlassCard";
import { GoldOfferCard } from "@/components/ui/GoldOfferCard";
import { IconBalls, IconCoach, IconScreen } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { validFor, type MyPackage, type PackageContents, type PackageShop, type ShopPackage } from "@/lib/domain/packages";
import { formatLongDate, formatPrice } from "@/lib/format";
import { useAccount } from "@/lib/hooks/useServices";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { usableWhen } from "@/lib/usableWhen";
import { useProviders } from "./AccountParts";
import { usePay } from "./parts";

const length = (min: number, s: Dictionary["live"]["pakker"]) => (min < 60 ? fmt(s.min, { n: min }) : min === 60 ? s.hour : fmt(s.hours, { n: String(min / 60).replace(".", ",") }));

/** Innholdet, én linje per ting. */
function contentLines(p: PackageContents, s: Dictionary["live"]["pakker"]) {
  return [
    ...(p.buckets > 0 ? [{ icon: IconBalls, text: fmt(p.buckets === 1 ? s.bucket : s.buckets, { n: p.buckets, name: p.bucketName }).replace(" ()", "") }] : []),
    ...(p.simulatorMin > 0 ? [{ icon: IconScreen, text: fmt(s.simulator, { time: length(p.simulatorMin, s) }) }] : []),
    ...(p.lessonMin > 0 ? [{ icon: IconCoach, text: fmt(s.lesson, { time: length(p.lessonMin, s) }) }] : []),
  ];
}

/** Pakkene i butikken: de man har, og de klubben selger. Bare medlemmer klubben har bekreftet, ser og kan kjøpe dem. */
export function Packages({ shop, onChange }: { shop: PackageShop; onChange: () => void }) {
  const s = useT().live.pakker;
  if (!shop.on) return null;
  const { member, payable, count, packages, mine } = shop;
  return (
    <>
      {mine.length > 0 && <MyPackages list={mine} />}
      {member ? (
        packages.length > 0 && (
          <section className="flex flex-col gap-2">
            <SectionHeader title={s.title} aside={s.membersOnly} className="mt-1" />
            {/* Flere pakker blas sidelengs, så maten og varene under ikke havner langt nede. Plassen øverst er til gullkortet som stikker opp. */}
            <ul className={`no-scrollbar m-0 flex list-none gap-3 -mt-4 pt-[54px] ${packages.length > 1 ? "-mx-4 snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-1" : ""}`}>
              {packages.map((p) => (
                <li key={p.id} className={`flex snap-start flex-col gap-2 ${packages.length > 1 ? "w-[86%] max-w-[360px] flex-none max-[359px]:w-full" : "w-full"}`}>
                  <PackageCard pack={p} payable={payable} onChange={onChange} />
                </li>
              ))}
            </ul>
            <p className="m-0 px-1 text-[12px] text-muted">{s.regret}</p>
          </section>
        )
      ) : (
        count > 0 && <MembersTeaser count={count} />
      )}
    </>
  );
}

function PackageCard({ pack: p, payable, onChange }: { pack: ShopPackage; payable: boolean; onChange: () => void }) {
  const club = useClub();
  const t = useT();
  const s = t.live.pakker;
  const { pay, busy, error, sheet } = usePay();
  const valid = validFor(p.validDays);
  const notes = [fmt(valid.unit === "months" ? s.validMonths : s.validDays, { n: valid.n }), usableWhen(p, t), p.saleEnds && fmt(s.saleEnds, { date: formatLongDate(Date.parse(`${p.saleEnds}T12:00:00Z`)) })].filter((x): x is string => !!x);
  const buy = async () => {
    await pay((back) => getServices().portal.payPackage(club.syntriq!.slug, p, back));
    onChange();
  };
  return (
    <>
      <GoldOfferCard
        className="flex-1"
        card={<GoldCardArt club={club} label={s.card} balls={p.buckets > 0} />}
        kicker={p.ordinaryNok ? fmt(s.save, { n: formatPrice(p.ordinaryNok - p.priceNok) }) : s.membersOnly}
        title={p.name}
        text={p.text}
        perks={contentLines(p, s).map((l) => l.text)}
        note={notes}
        price={formatPrice(p.priceNok)}
        was={p.ordinaryNok ? formatPrice(p.ordinaryNok) : undefined}
        wasLabel={s.ordinary}
        action={p.state !== "ok" ? <span className="text-right text-[14px] font-bold text-gold-text">{p.state === "max" ? s.max : s.soldOut}</span> : payable && <PillButton variant="gold" disabled={busy} aria-label={fmt(s.buyName, { name: p.name })} onClick={buy}>{busy ? t.live.sending : s.buy}</PillButton>}
      />
      {!payable && p.state === "ok" && <p className="m-0 px-1 text-[13px] text-muted">{s.notPayable}</p>}
      {error && <p role="alert" className="m-0 rounded-[18px] border border-warn/55 bg-white/10 px-4 py-3 text-[14px]">{error}</p>}
      {sheet}
    </>
  );
}

function MyPackages({ list }: { list: readonly MyPackage[] }) {
  const t = useT();
  const s = t.live.pakker;
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={s.mine} className="mt-1" />
      <GlassCard as="ul" className="m-0 flex list-none flex-col px-4">
        {list.map((p, i) => (
          <li key={p.id} className={`flex flex-col gap-2 py-3.5 ${i === list.length - 1 ? "" : "border-b border-divider"}`}>
            <span className="flex flex-col gap-0.5">
              <b className="text-[16px] leading-tight font-semibold">{p.name}</b>
              {/* Tidspunktet er midnatt etter den siste dagen. */}
              <span className="text-[13px] text-muted">{fmt(s.expires, { date: formatLongDate(p.expiresAt - 1) })}</span>
            </span>
            {contentLines(p, s).map(({ icon: Icon, text }) => (
              <span key={text} className="flex items-center gap-2.5 text-[14px]"><Icon size={20} />{text}</span>
            ))}
            {usableWhen(p, t) && <span className="text-[13px] text-muted">{usableWhen(p, t)}</span>}
          </li>
        ))}
      </GlassCard>
      <p className="m-0 px-1 text-[12px] text-muted">{s.soon}</p>
    </section>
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
