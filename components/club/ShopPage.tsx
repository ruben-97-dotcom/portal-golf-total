"use client";
import { useState } from "react";
import { GlassIconButton } from "@/components/ui/BackButton";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { GoldOfferCard } from "@/components/ui/GoldOfferCard";
import { IconBag, IconCheck, IconLock, IconPlus } from "@/components/ui/icons";
import { PhotoTile } from "@/components/ui/PhotoTile";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { formatKr } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_OFFERS, DEMO_POPULAR, discountPercent, SIM10_PER_HOUR, type OfferId } from "@/lib/preview/demoData";
import { useOfferAccess } from "@/lib/hooks/useServices";
import { useClub } from "./ClubContext";
import { MembersOnlyCard } from "./MembersOnlyCard";
import { GoldCardArt } from "./GoldCardArt";
import { MODULE_ICON } from "./moduleLinks";
import { PageHeader } from "./PageHeader";
import { Screen } from "./Screen";

/**
 * Butikk: pakker og klippekort (ikke kafé og proshop – de ligger bak Kafé-kortet på forsiden). To bildefliser,
 * simulatorens klippekort i gull, og «Populært nå». Handlekurven teller det som er lagt i den. Alle ser prisene, men bare medlemmer i klubben kan kjøpe (ellers MembersOnlyCard øverst og hengelås).
 * FORHÅNDSVISNING MED DEMODATA: produkter og priser er oppdiktet (lib/preview/demoData.ts), og handlekurven er bare
 * i minnet. Betaling (Vipps) og saldo kommer i fase 3 og 4.
 */
export function ShopPage() {
  const club = useClub();
  const t = useT();
  const [cart, setCart] = useState<OfferId[]>([]);
  const add = (id: OfferId) => setCart((c) => (c.includes(id) ? c : [...c, id]));
  const sim = DEMO_OFFERS.sim10;
  const maxPackage = Math.max(...Object.values(DEMO_OFFERS).filter((o) => o.kind === "package").map(discountPercent));
  // Tilbudene er bare for medlemmer i klubben. Gjester og de som ikke er logget inn ser hvorfor, og hva de kan gjøre.
  const access = useOfferAccess(club.slug);
  const member = access === "member";

  return (
    <Screen image={club.images.simulator}>
      <PageHeader
        title={t.shop.title}
        sub={t.shop.sub}
        right={
          member && <GlassIconButton label={cart.length ? fmt(t.shop.cartCount, { n: cart.length }) : t.shop.cart} size={40}>
            <IconBag size={18} strokeWidth={2} />
            {cart.length > 0 && (
              <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-sg-signal px-1 text-[11px] font-bold text-sg-green-deep">{cart.length}</span>
            )}
          </GlassIconButton>
        }
      />
      {access !== undefined && <main className="flex flex-col gap-3 px-4">
        {!member && <MembersOnlyCard access={access} />}
        <div className="grid grid-cols-2 gap-2.5">
          <PhotoTile href="#pakker" image={club.images.simulator} icon={MODULE_ICON.simulator} title={t.shop.packages} sub={fmt(t.shop.packagesSub, { n: maxPackage })} height={130} subSize={11} />
          <PhotoTile href="#klippekort" image={club.images.ballmaskin} icon={MODULE_ICON.ballmaskin} title={t.shop.clipcards} sub={t.shop.clipcardsSub} height={130} position="center 65%" subSize={11} />
        </div>

        <div id="klippekort" className="scroll-mt-4">
          <GoldOfferCard
            className="mt-11"
            card={<GoldCardArt club={club} label={t.offers.clipCardLabel} />}
            kicker={member ? t.offers.clipCard : t.membersOnly.memberPrice}
            title={t.offers.simTitle}
            perks={t.offers.simPerks.map((p) => fmt(p, { hour: formatKr(SIM10_PER_HOUR) }))}
            price={formatKr(sim.priceNok)}
            was={formatKr(sim.wasNok)}
            action={
              !member ? (
                <MembersOnlyBadge />
              ) : (
              <button type="button" onClick={() => add("sim10")} className="bg-gold inline-flex min-h-[46px] items-center gap-1.5 rounded-full px-5 text-[15px] font-extrabold text-gold-ink">
                {cart.includes("sim10") && <IconCheck size={15} strokeWidth={2.8} />}
                {t.offers.buy}
              </button>
              )
            }
          />
        </div>

        <section id="pakker" aria-labelledby="populaert" className="mt-1.5 flex scroll-mt-4 flex-col gap-3">
          <SectionHeader id="populaert" title={t.shop.popular} aside={member ? t.common.seeAll : t.membersOnly.badge} />
          <ul className="no-scrollbar -mr-4 flex gap-2.5 overflow-x-auto pr-4">
            {DEMO_POPULAR.map((id) => {
              const o = DEMO_OFFERS[id];
              const item = t.offers.items[id];
              const inCart = cart.includes(id);
              return (
                <li key={id} className="glass flex w-[150px] flex-none flex-col gap-2 rounded-[22px] p-1.5">
                  <span className="relative block">
                    <ClubPhoto src={club.images[o.image]} icon={MODULE_ICON[o.image === "ballmaskin" ? "ballmaskin" : o.image]} className="block h-24 w-full rounded-[16px]" />
                    <span className="absolute top-1.5 left-1.5">
                      <Chip tone="gold" className="!normal-case">{fmt(t.offers.discount, { n: discountPercent(o) })}</Chip>
                    </span>
                  </span>
                  <span className="flex flex-col gap-0.5 px-1.5">
                    <span className="text-[14px] leading-tight font-semibold">{item.name}</span>
                    <span className="text-[11px] text-muted">{item.sub}</span>
                  </span>
                  <span className="flex items-center justify-between pr-1 pb-1 pl-1.5">
                    <span className="flex flex-col">
                      <b className="text-[15px] font-bold">{formatKr(o.priceNok)}</b>
                      <s className="text-[13px] opacity-55">{formatKr(o.wasNok)}</s>
                    </span>
                    {member ? (
                    <button
                      type="button"
                      aria-label={`${t.offers.add}: ${item.name}`}
                      aria-pressed={inCart}
                      onClick={() => add(id)}
                      className="-m-1.5 grid h-11 w-11 place-items-center"
                    >
                      <span className={`grid h-[30px] w-[30px] place-items-center rounded-full ${inCart ? "bg-sg-signal text-sg-green-deep" : "bg-white text-on-white"}`}>
                        {inCart ? <IconCheck size={14} strokeWidth={2.8} /> : <IconPlus size={15} />}
                      </span>
                    </button>
                    ) : (
                      <span role="img" aria-label={fmt(t.membersOnly.locked, { name: item.name })} className="grid h-[30px] w-[30px] place-items-center rounded-full bg-white/12">
                        <IconLock size={14} strokeWidth={2.2} />
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </main>}
    </Screen>
  );
}

/** I stedet for «Kjøp» for den som ikke er medlem i klubben. */
function MembersOnlyBadge() {
  const t = useT();
  return (
    <span className="glass inline-flex min-h-[46px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold">
      <IconLock size={14} strokeWidth={2.2} />
      {t.membersOnly.badge}
    </span>
  );
}
