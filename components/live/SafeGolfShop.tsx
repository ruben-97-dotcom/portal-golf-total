"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { IconBalls, IconCheck, IconClock, IconPlus } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Sheet } from "@/components/ui/Sheet";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { basketCount, basketTotal, changeQty, type Basket } from "@/lib/domain/basket";
import type { PortalBooking } from "@/lib/domain/portal";
import { ballsToOffer, fitBasket, roundPlan, splitByReady, type ClubhouseVisit, type PortalShop, type ShopItem } from "@/lib/domain/shop";
import type { EpochMs } from "@/lib/domain/types";
import { formatPrice, formatTime } from "@/lib/format";
import { setCart, useCart } from "@/lib/hooks/useCart";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { forgetReturn, rememberReturn } from "@/lib/shopReturn";
import { loadShop, ShopItems, useMyShop } from "./LiveShopPage";
import { LoadGate, Note, PickupNumber, useLoad } from "./parts";
import { Checkout, type PickupPlan } from "./ShopCheckoutPage";
import { usePaymentResult } from "./usePaymentResult";

type View = { kind: "items" } | { kind: "balls" } | { kind: "checkout" } | { kind: "ordered"; booking: PortalBooking } | { kind: "payment"; id: string; cancelled: boolean; returned: boolean };

const NO_BOOKINGS: PortalBooking[] = [];

/**
 * Butikken inne i SafeGolf, i SafeGolf sitt lyse uttrykk (`sg-paper` i globals.css): et ark over banen, som fortsatt står åpen under. Viser bare det klubben har krysset av for
 * SafeGolf, og alt til og med betalingen skjer her. Bestillingen følges i den samme boblen som ellers.
 *
 * Laget kjenner kunden (navn og telefon til bestillingen), og skal derfor ALDRI kjenne delingen: ikke hent nøkkelen for
 * runden eller posisjonen hit (lib/domain/anonymousPosition.ts). Hullet brukes bare til å komme tilbake, og sendes ikke.
 * `visits` er grove klokkeslett (hele ti minutter) SafeGolf har regnet ut på telefonen. De avgjør hva som rekker å bli klart,
 * og sendes heller ikke: klubben får bare hentetiden kunden selv velger i kassen.
 */
export function SafeGolfShop({ hole, visits, payment, onClose }: { hole: number | null; /** Når man er ved klubbhuset igjen. Tom når vi ikke vet det. */ visits: readonly ClubhouseVisit[]; /** Tilbake fra Vipps eller Stripe. */ payment: { id: string; cancelled: boolean } | null; onClose: () => void }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const cart = `${slug}.safegolf`;
  const s = useT().live.butikk.round;
  const [view, setView] = useState<View>(payment ? { kind: "payment", ...payment, returned: true } : { kind: "items" });
  const [loaded, reload] = useLoad(slug, () => loadShop(slug, "safegolf"));
  const now = useNow();
  const [unpaid, setUnpaid] = useState(false);

  const items = () => setView({ kind: "items" });
  // «Mat under runden» og «Til etter runden», og spørsmålet om golfballer: testkundene først.
  const [tab, setTab] = useState<Tab | null>(null);
  const asked = useRef(false);
  function toCheckout(balls: readonly ShopItem[]) {
    setUnpaid(false);
    setView({ kind: balls.length && !asked.current ? "balls" : "checkout" });
    asked.current = true;
  }

  return (
    <Sheet
      title={s.title}
      lead={view.kind === "items" ? s.lead : undefined}
      page={view.kind === "items" ? `items.${tab ?? ""}` : view.kind}
      onBack={view.kind === "checkout" || view.kind === "balls" ? items : undefined}
      backLabel={s.more}
      onClose={onClose}
      className="sg-paper font-sora"
    >
      {view.kind === "payment" ? (
        <Payment key={view.id} {...view} slug={slug} cart={cart} onItems={items} onClose={onClose} />
      ) : view.kind === "ordered" ? (
        <Ordered booking={view.booking} onClose={onClose} />
      ) : (
        <LoadGate of={loaded} retry={reload}>
          {(all) => {
            const when = club.test && all.pickTime && now !== undefined ? shopWhen(all, visits, tab, now) : null;
            const shop = when?.shop ?? all;
            return !shop.open ? (
              <Note>{s.closed}</Note>
            ) : view.kind === "items" || now === undefined ? (
              <Items
                shop={shop}
                cart={cart}
                onNext={(basket) => {
                  setCart(cart, { occasion: "naa", basket });
                  toCheckout(club.test ? ballsToOffer(shop.items, basket) : []);
                }}
                top={when && <When {...when} onTab={setTab} />}
                bottom={when && when.late.length > 0 && <Late items={when.late} onAfter={() => setTab("etter")} />}
              />
            ) : view.kind === "balls" ? (
              <Balls shop={shop} cart={cart} onNext={() => toCheckout([])} />
            ) : (
              <>
                {unpaid && <Note>{s.notPaid}</Note>}
                <Checkout
                  shop={shop}
                  mine={NO_BOOKINGS}
                  now={now}
                  place="safegolf"
                  cart={cart}
                  plan={when ? pickupPlan(when, s) : undefined}
                  empty={<PillButton className="self-start" onClick={items}>{s.more}</PillButton>}
                  onRejected={reload}
                  onDone={(booking) => setView({ kind: "ordered", booking })}
                  flow={{
                    started: (id) => rememberReturn(id, hole),
                    settled: (id) => {
                      forgetReturn();
                      setView({ kind: "payment", id, cancelled: false, returned: false });
                    },
                    closed: () => {
                      forgetReturn();
                      setUnpaid(true);
                      reload();
                    },
                  }}
                />
              </>
            );
          }}
        </LoadGate>
      )}
    </Sheet>
  );
}

type Tab = "under" | "etter";
type RoundTexts = ReturnType<typeof useT>["live"]["butikk"]["round"];
interface ShopWhen {
  tab: Tab;
  /** Butikken med bare det som rekker å bli klart. */
  shop: PortalShop;
  late: readonly ShopItem[];
  passing: ClubhouseVisit | null;
  finish: ClubhouseVisit | null;
}

/** Hva som vises i de to delene. Er man på vei inn for siste gang, åpnes «Til etter runden» først. */
function shopWhen(raw: PortalShop, visits: readonly ClubhouseVisit[], picked: Tab | null, now: EpochMs): ShopWhen {
  const { passing, finish } = roundPlan(visits, now);
  const tab = picked ?? (finish && !passing ? "etter" : "under");
  if (tab === "etter" || !passing) return { tab, shop: raw, late: [], passing, finish };
  const { ready, late } = splitByReady(raw.items, passing.at, now);
  return { tab, shop: { ...raw, items: ready }, late, passing, finish };
}

function pickupPlan({ tab, passing, finish }: ShopWhen, s: RoundTexts): PickupPlan {
  if (tab === "etter") return { title: s.tabs.etter, moments: finish ? [{ at: finish.at, title: s.whenFinished }] : [], asap: true };
  return { title: s.tabs.under, moments: passing ? [{ at: passing.at, title: s.whenPassing }] : [], asap: !passing };
}

/** De to delene øverst i butikken, og når man omtrent er ved klubbhuset. */
function When({ tab, passing, finish, shop, onTab }: ShopWhen & { onTab: (t: Tab) => void }) {
  const s = useT().live.butikk.round;
  const visit = tab === "under" ? passing : finish;
  const known = passing !== null || finish !== null;
  const text = tab === "etter" ? (finish ? s.finishText : s.after) : passing ? (shop.items.length ? fmt(s.passingText, { n: passing.afterHole }) : s.noneReady) : known ? s.noPassing : s.unknown;
  return (
    <>
      <div role="group" aria-label={s.tabsLabel} className="grid grid-cols-2 gap-1 rounded-full bg-glass-soft p-1">
        {(["under", "etter"] as const).map((x) => (
          <button key={x} type="button" aria-pressed={x === tab} onClick={() => onTab(x)} className={`min-h-11 rounded-full px-2 text-[14px] font-bold transition ${x === tab ? "bg-white text-on-white" : ""}`}>
            {s.tabs[x]}
          </button>
        ))}
      </div>
      <GlassCard className="flex items-start gap-3 p-4">
        <IconClock size={22} className="mt-0.5 flex-none" />
        <div className="flex min-w-0 flex-col gap-1" aria-live="polite">
          {visit && <b className="text-[16px] leading-tight font-bold">{fmt(tab === "under" ? s.passing : s.finish, { time: formatTime(visit.at) })}</b>}
          <span className="text-[14px] leading-snug">{text}</span>
          {known && <span className="text-[12px] leading-snug text-muted">{s.private}</span>}
        </div>
      </GlassCard>
    </>
  );
}

/** Det som ikke rekker å bli klart til man passerer. Kan bestilles til etter runden. */
function Late({ items, onAfter }: { items: readonly ShopItem[]; onAfter: () => void }) {
  const s = useT().live.butikk.round;
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={s.late} className="mt-1" />
      <GlassCard className="flex flex-col px-3.5 pb-3.5">
        {items.map((i) => (
          <span key={i.id} className="flex items-baseline justify-between gap-3 border-b border-divider py-3 text-[14px] text-muted last-of-type:border-0">
            <b className="font-semibold">{i.name}</b>
            <span className="flex-none tabular">{fmt(s.latePrep, { n: i.prepMin })}</span>
          </span>
        ))}
        <PillButton variant="glass" onClick={onAfter}>{s.lateCta}</PillButton>
      </GlassCard>
    </section>
  );
}

/** Ett trykk legger ballene i kurven og går videre til kassen. */
function Balls({ shop: raw, cart: cartOf, onNext }: { shop: PortalShop; cart: string; onNext: () => void }) {
  const t = useT().live.butikk;
  const s = t.round.balls;
  const shop = useMyShop(raw, useClub().syntriq!.slug);
  const basket = fitBasket(useCart(cartOf).basket, shop.items, "naa");
  // Listen står fast mens man trykker, også når den første ballen er lagt i kurven.
  const [offer] = useState(() => ballsToOffer(shop.items, basket));
  return (
    <>
      <Title lead={s.lead}>{s.title}</Title>
      <GlassCard as="ul" className="m-0 flex list-none flex-col px-3">
        {offer.map((i) => (
          <li key={i.id} className="border-b border-divider last:border-0">
            <button
              type="button"
              className="flex w-full items-center gap-3 py-3 text-left"
              onClick={() => {
                setCart(cartOf, { occasion: "naa", basket: changeQty(basket, i.id, 1, i.max) });
                onNext();
              }}
            >
              <ClubPhoto src={i.image} icon={IconBalls} iconSize={26} className="block h-16 w-16 flex-none rounded-[14px]" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <b className="text-[15px] leading-tight font-semibold">{i.name}</b>
                <b className="text-[15px] font-bold tabular">{formatPrice(i.priceNok)}</b>
              </span>
              <span className="inline-flex min-h-11 flex-none items-center gap-1.5 rounded-full bg-sg-signal px-4 text-[14px] font-bold text-sg-green-deep">
                <IconPlus size={16} />
                {s.add}
              </span>
            </button>
          </li>
        ))}
      </GlassCard>
      <PillButton variant="glass" size="lg" onClick={onNext}>{s.no}</PillButton>
    </>
  );
}

function Title({ children, lead }: { children: ReactNode; lead?: string }) {
  return (
    <div className="px-1">
      <h2 className="m-0 text-[22px] leading-tight font-bold tracking-tight">{children}</h2>
      {lead && <p className="m-0 mt-1 text-[14px] text-muted">{lead}</p>}
    </div>
  );
}

function Items({ shop: raw, cart: cartOf, onNext, top, bottom }: { shop: PortalShop; cart: string; onNext: (basket: Basket) => void; top?: ReactNode; bottom?: ReactNode }) {
  const t = useT().live.butikk;
  const shop = useMyShop(raw, useClub().syntriq!.slug);
  const basket = fitBasket(useCart(cartOf).basket, shop.items, "naa");
  const count = basketCount(basket);
  if (!shop.items.length && !top) return <Note>{t.round.nothing}</Note>;
  return (
    <>
      {top}
      <ShopItems items={shop.items} basket={basket} onChange={(next) => setCart(cartOf, { occasion: "naa", basket: next })} />
      {bottom}
      {count > 0 && (
        <StickyActionBar
          summary={
            <span className="flex flex-col" aria-live="polite">
              <span className="text-[12px] text-muted">{count === 1 ? t.cartOne : fmt(t.cart, { n: count })}</span>
              <b className="text-[18px] font-bold tabular">{formatPrice(basketTotal(basket, shop.items))}</b>
            </span>
          }
          action={<PillButton variant="green" size="lg" onClick={() => onNext(basket)}>{t.toCheckout}</PillButton>}
        />
      )}
    </>
  );
}

function BackToRound({ onClose }: { onClose: () => void }) {
  return <PillButton variant="green" size="lg" onClick={onClose}>{useT().live.butikk.round.back}</PillButton>;
}

/** Klubber uten betaling i appen: bestilt, og betales når man henter. */
function Ordered({ booking, onClose }: { booking: PortalBooking; onClose: () => void }) {
  const s = useT().live.butikk;
  return (
    <>
      <Title lead={s.doneLead}>{s.done}</Title>
      {booking.order && <PickupNumber order={booking.order} />}
      <GlassCard className="flex flex-col gap-2 p-4 text-[14px]">
        <b className="font-semibold">{booking.title}</b>
        <span className="text-muted">{s.payAtClub}</span>
        <span className="text-muted">{s.follow}</span>
      </GlassCard>
      <BackToRound onClose={onClose} />
    </>
  );
}

function Payment({ id, cancelled, returned, slug, cart, onItems, onClose }: { id: string; cancelled: boolean; returned: boolean; slug: string; cart: string; onItems: () => void; onClose: () => void }) {
  const t = useT().live;
  const { state, order } = usePaymentResult(slug, id, cancelled, cart);
  const text = t.pay.page[state];
  useEffect(() => {
    if (returned) forgetReturn();
  }, [returned]);
  return (
    <>
      {state === "betalt" && (
        <span className="grid h-[64px] w-[64px] place-items-center self-center rounded-full bg-sg-signal text-sg-green-deep">
          <IconCheck size={30} strokeWidth={2.8} />
        </span>
      )}
      <Title>{text.title}</Title>
      {order && <PickupNumber order={order} />}
      <GlassCard className="flex flex-col gap-2 p-4 text-[14px]">
        <p aria-live="polite" className="m-0">{state === "avbrutt" ? t.butikk.round.notPaid : text.text}</p>
        {order && <p className="m-0 text-muted">{t.butikk.follow}</p>}
        {returned && <p className="m-0 text-muted">{t.butikk.round.sharing}</p>}
      </GlassCard>
      {state === "avbrutt" && <PillButton size="lg" onClick={onItems}>{t.butikk.round.more}</PillButton>}
      <BackToRound onClose={onClose} />
    </>
  );
}
