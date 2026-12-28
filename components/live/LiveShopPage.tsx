"use client";
import { useEffect, useMemo } from "react";
import { useClub } from "@/components/club/ClubContext";
import { Chip } from "@/components/ui/Chip";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconBag, IconBalls, IconCoffee, IconMinus, IconPlus } from "@/components/ui/icons";
import { PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { isConfirmedMember } from "@/lib/domain/account";
import { basketCount, basketTotal, changeQty, type Basket } from "@/lib/domain/basket";
import { fitBasket, itemsFor, occasionsIn, SHOP_SECTIONS, withMemberPrices, type PortalShop, type ShopItem, type ShopPlace } from "@/lib/domain/shop";
import { NO_PACKAGES } from "@/lib/domain/packages";
import { formatPrice } from "@/lib/format";
import { setCart, useCart } from "@/lib/hooks/useCart";
import { useAccount } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useProviders } from "./AccountParts";
import { Packages } from "./Packages";
import { LivePage, LoadGate, Note, useLoad } from "./parts";

/** Butikken hos klubber koblet til portalen. Klubben bestemmer varer, priser og hva som kan kjøpes når. */
export function LiveShopPage() {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const s = useT().live.butikk;
  // Pakkene hentes sammen med varene, så ingenting hopper mens man skal trykke. Feiler de, vises butikken uten.
  const [loaded, reload] = useLoad(slug, async () => {
    const [shop, packages] = await Promise.all([loadShop(slug), club.test ? getServices().account.packages(slug).catch(() => NO_PACKAGES) : NO_PACKAGES]);
    return { shop, packages };
  });
  useEffect(() => {
    if (!club.test) return;
    const back = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [club.test, reload]);
  return (
    <LivePage title={s.title} lead={s.lead} back={`/${club.slug}`} bottom="nav" profile>
      <LoadGate of={loaded} retry={reload}>
        {({ shop, packages }) => (
          <>
            <Packages shop={packages} onChange={reload} />
            {shop.open ? <OpenShop shop={shop} /> : packages.count > 0 || packages.mine.length > 0 ? <BallsRow /> : <ClosedShop />}
          </>
        )}
      </LoadGate>
    </LivePage>
  );
}

/** Butikken, og ferskt svar på om klubben har bekreftet medlemskapet, for medlemsprisene. */
export const loadShop = (slug: string, place?: ShopPlace) => Promise.all([getServices().portal.shop(slug, place), getServices().account.sync()]).then(([shop]) => shop);

/** Prisene slik den som ser på betaler dem. */
export function useMyShop(shop: PortalShop, slug: string): PortalShop {
  const confirmed = isConfirmedMember(useAccount(), slug);
  return useMemo(() => withMemberPrices(shop, confirmed), [shop, confirmed]);
}

function MemberNote() {
  const club = useClub();
  const s = useT().live.butikk;
  const account = useAccount();
  const providers = useProviders();
  if (account === undefined || (account === null && !providers?.length)) return null;
  const status = account?.memberships[club.syntriq!.slug];
  return (
    <GlassCard className="flex items-center justify-between gap-3 p-4">
      <p className="m-0 text-[13px] text-muted">{account === null ? s.memberLogin : s.memberStatus[status === "venter" || status === "avslatt" ? status : "ingen"]}</p>
      {!status && <PillLink href={`/${club.slug}/logg-inn`} variant="glass" size="sm" className="!min-h-11 flex-none">{account === null ? s.memberLoginCta : s.memberChoose}</PillLink>}
    </GlassCard>
  );
}

function ClosedShop() {
  const club = useClub();
  const s = useT().live.butikk;
  return (
    <GlassCard className="flex flex-col items-center rounded-[26px] p-6 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-[16px] bg-glass-soft">
        <IconBag size={28} />
      </span>
      <h2 className="mt-4 text-[22px] font-semibold tight">{s.soon}</h2>
      <p className="mt-2 text-[14px] text-muted">{s.soonText}</p>
      {club.features.modules.ballmaskin && (
        <PillLink href={`/${club.slug}/baller`} variant="green" size="lg" className="mt-6">
          {s.balls}
        </PillLink>
      )}
    </GlassCard>
  );
}

function BallsRow() {
  const club = useClub();
  const s = useT().live.butikk;
  return (
    club.features.modules.ballmaskin && (
      <GlassCard className="px-3.5">
        <GlassRow href={`/${club.slug}/baller`} icon={IconBalls} title={s.balls} sub={s.ballsSub} last />
      </GlassCard>
    )
  );
}

function OpenShop({ shop: raw }: { shop: PortalShop }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const shop = useMyShop(raw, slug);
  const s = useT().live.butikk;
  const cart = useCart(slug);
  const occasions = occasionsIn(shop.items);
  const occasion = occasions.find((o) => o === cart.occasion) ?? occasions[0];
  if (!occasion) return <Note>{s.nothing}</Note>;

  const items = itemsFor(shop.items, occasion);
  const basket = fitBasket(cart.basket, shop.items, occasion);
  const count = basketCount(basket);
  return (
    <>
      {occasions.length > 1 && (
        <div role="group" aria-label={s.when} className="flex flex-col gap-2">
          <span className="text-[13px] text-muted">{s.when}</span>
          <div className="no-scrollbar -mr-4 flex gap-2 overflow-x-auto pr-4">
            {occasions.map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={o === occasion}
                onClick={() => setCart(slug, { occasion: o, basket: fitBasket(basket, shop.items, o) })}
                className={`inline-flex min-h-11 flex-none items-center rounded-full px-4 text-[14px] font-semibold transition ${o === occasion ? "bg-white text-on-white" : "glass text-white"}`}
              >
                {s.occasion[o]}
              </button>
            ))}
          </div>
        </div>
      )}
      {items.some((i) => i.memberNok !== null) && <MemberNote />}
      <ShopItems items={items} basket={basket} onChange={(next) => setCart(slug, { occasion, basket: next })} />
      <BallsRow />
      {count > 0 && (
        <>
          <div aria-hidden className="h-[84px]" />
          <div className="fixed inset-x-[14px] z-30 mx-auto max-w-[560px]" style={{ bottom: `calc(${club.features.safegolf ? 120 : 94}px + env(safe-area-inset-bottom) * 0.5)` }}>
            <div className="flex items-center gap-3 rounded-[26px] border border-tabbar-border bg-sticky py-2 pr-2 pl-4 shadow-tabbar blur-bar">
              <span className="flex min-w-0 flex-1 flex-col" aria-live="polite">
                <span className="text-[12px] text-white/80">{count === 1 ? s.cartOne : fmt(s.cart, { n: count })}</span>
                <b className="text-[18px] font-bold tabular">{formatPrice(basketTotal(basket, items))}</b>
              </span>
              <PillLink href={`/${club.slug}/butikk/kjop`} variant="green">{s.toCheckout}</PillLink>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** Varene, gruppert. */
export function ShopItems({ items, basket, onChange }: { items: readonly ShopItem[]; basket: Basket; onChange: (b: Basket) => void }) {
  const s = useT().live.butikk;
  return SHOP_SECTIONS.map((section) => {
    const list = items.filter((i) => i.section === section);
    return (
      list.length > 0 && (
        <section key={section} className="flex flex-col gap-2">
          <SectionHeader title={s.sections[section]} className="mt-1" />
          <GlassCard as="ul" className="m-0 flex list-none flex-col px-3">
            {list.map((item, i) => (
              <ItemRow key={item.id} item={item} qty={basket[item.id] ?? 0} last={i === list.length - 1} onChange={(d) => onChange(changeQty(basket, item.id, d, item.max))} />
            ))}
          </GlassCard>
        </section>
      )
    );
  });
}

function ItemRow({ item, qty, last, onChange }: { item: ShopItem; qty: number; last: boolean; onChange: (delta: number) => void }) {
  const s = useT().live.butikk;
  const out = item.max === 0;
  return (
    <li className={`flex items-center gap-3 py-3 ${last ? "" : "border-b border-divider"} ${out ? "opacity-60" : ""}`}>
      <ClubPhoto src={item.image} icon={item.section === "mat" || item.section === "drikke" || item.section === "meny" ? IconCoffee : IconBag} iconSize={24} className="block h-16 w-16 flex-none rounded-[14px]" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[15px] leading-tight font-semibold">{item.name}</b>
        {item.contents.length > 0 && <span className="text-[12px] leading-snug text-muted">{item.contents.map((c) => (c.qty > 1 ? `${c.qty} × ${c.name}` : c.name)).join(" + ")}</span>}
        {item.text && <span className="line-clamp-2 text-[12px] leading-snug text-muted">{item.text}</span>}
        <span className="mt-0.5 flex flex-wrap items-center gap-2">
          <b className="text-[15px] font-bold tabular">{formatPrice(item.priceNok)}</b>
          {item.ordinaryNok !== null && (
            <span className="text-[12px] text-muted">
              {s.memberPrice} · <s className="tabular">{formatPrice(item.ordinaryNok)}</s>
            </span>
          )}
          {item.memberNok !== null && <span className="text-[12px] text-muted tabular">{fmt(s.memberFor, { n: formatPrice(item.memberNok) })}</span>}
          {item.savesNok > 0 && <Chip tone="green" className="!normal-case">{fmt(s.saves, { n: formatPrice(item.savesNok) })}</Chip>}
          {out ? <span className="text-[12px] font-semibold">{s.soldOut}</span> : item.few && <span className="text-[12px] font-semibold text-warn">{s.few}</span>}
        </span>
      </span>
      {!out && <QtyButtons name={item.name} qty={qty} max={item.max} onChange={onChange} />}
    </li>
  );
}

export function QtyButtons({ name, qty, max, onChange }: { name: string; qty: number; max: number; onChange: (delta: number) => void }) {
  const s = useT().live.butikk;
  const round = "grid h-9 w-9 place-items-center rounded-full";
  return (
    <span className="-mr-1 flex flex-none items-center">
      {qty > 0 && (
        <>
          <button type="button" aria-label={fmt(s.less, { name })} onClick={() => onChange(-1)} className="grid h-11 w-10 place-items-center">
            <span className={`${round} bg-white/14`}><IconMinus size={16} /></span>
          </button>
          <b className="w-5 text-center text-[16px] tabular" aria-label={fmt(s.inCart, { n: qty })}>{qty}</b>
        </>
      )}
      <button type="button" aria-label={fmt(s.add, { name })} disabled={qty >= max} onClick={() => onChange(1)} className="grid h-11 w-11 place-items-center disabled:opacity-40">
        <span className={`${round} bg-sg-signal text-sg-green-deep`}><IconPlus size={17} /></span>
      </button>
    </span>
  );
}
