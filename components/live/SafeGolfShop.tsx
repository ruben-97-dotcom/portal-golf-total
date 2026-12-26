"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useClub } from "@/components/club/ClubContext";
import { SafeGolfLogo } from "@/components/brand/SafeGolfLogo";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck, IconChevronLeft } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { basketCount, basketTotal } from "@/lib/domain/basket";
import type { PortalBooking } from "@/lib/domain/portal";
import { fitBasket, type PortalShop } from "@/lib/domain/shop";
import { formatPrice } from "@/lib/format";
import { setCart, useCart } from "@/lib/hooks/useCart";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { forgetReturn, rememberReturn } from "@/lib/shopReturn";
import { loadShop, ShopItems, useMyShop } from "./LiveShopPage";
import { LoadGate, Note, PickupNumber, useLoad } from "./parts";
import { Checkout } from "./ShopCheckoutPage";
import { usePaymentResult } from "./usePaymentResult";

type View = { kind: "items" } | { kind: "checkout" } | { kind: "ordered"; booking: PortalBooking } | { kind: "payment"; id: string; cancelled: boolean; returned: boolean };

const NO_BOOKINGS: PortalBooking[] = [];

/**
 * Butikken inne i SafeGolf, i SafeGolf sitt lyse uttrykk (`sg-paper` i globals.css): et lag over banen, som fortsatt står åpen under. Viser bare det klubben har krysset av for
 * SafeGolf, og alt til og med betalingen skjer her. Bestillingen følges i den samme boblen som ellers.
 *
 * Laget kjenner kunden (navn og telefon til bestillingen), og skal derfor ALDRI kjenne delingen: ikke hent nøkkelen for
 * runden eller posisjonen hit (lib/domain/anonymousPosition.ts). Hullet brukes bare til å komme tilbake, og sendes ikke.
 */
export function SafeGolfShop({ hole, payment, onClose }: { hole: number | null; /** Tilbake fra Vipps eller Stripe. */ payment: { id: string; cancelled: boolean } | null; onClose: () => void }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const cart = `${slug}.safegolf`;
  const s = useT().live.butikk.round;
  const [view, setView] = useState<View>(payment ? { kind: "payment", ...payment, returned: true } : { kind: "items" });
  const [loaded, reload] = useLoad(slug, () => loadShop(slug, "safegolf"));
  const now = useNow();
  const [unpaid, setUnpaid] = useState(false);

  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    box.current?.scrollTo(0, 0);
  }, [view.kind]);
  const items = () => setView({ kind: "items" });
  const back = view.kind === "checkout" ? items : onClose;

  return (
    <div
      ref={box}
      role="dialog"
      aria-modal
      aria-labelledby="runde-butikk"
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && back()}
      className="sg-paper fixed inset-0 z-30 overflow-y-auto overscroll-contain font-sora"
      style={{ outline: "none" }}
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-divider bg-sticky px-3 py-1.5" style={{ paddingTop: "calc(6px + env(safe-area-inset-top))" }}>
        <button type="button" onClick={back} className="flex min-h-11 items-center gap-1.5 rounded-full bg-glass-soft pr-4 pl-2.5 text-[14px] font-semibold">
          <IconChevronLeft size={18} strokeWidth={2.2} />
          {view.kind === "checkout" ? s.more : hole ? fmt(s.backHole, { n: hole }) : s.back}
        </button>
        <SafeGolfLogo variant="farge" height={18} />
      </header>
      <main className="mx-auto flex max-w-xl flex-col gap-3 px-4 pt-3" style={{ paddingBottom: "calc(130px + env(safe-area-inset-bottom))" }}>
        {view.kind === "payment" ? (
          <Payment key={view.id} {...view} slug={slug} cart={cart} onItems={items} onClose={onClose} />
        ) : view.kind === "ordered" ? (
          <Ordered booking={view.booking} onClose={onClose} />
        ) : (
          <>
            <Title lead={view.kind === "checkout" ? undefined : s.lead}>{s.title}</Title>
            <LoadGate of={loaded} retry={reload}>
              {(shop) =>
                !shop.open ? (
                  <Note>{s.closed}</Note>
                ) : view.kind === "items" || now === undefined ? (
                  <Items shop={shop} cart={cart} onNext={() => (setUnpaid(false), setView({ kind: "checkout" }))} />
                ) : (
                  <>
                    {unpaid && <Note>{s.notPaid}</Note>}
                    <Checkout
                      shop={shop}
                      mine={NO_BOOKINGS}
                      now={now}
                      place="safegolf"
                      cart={cart}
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
                )
              }
            </LoadGate>
          </>
        )}
      </main>
    </div>
  );
}

function Title({ children, lead }: { children: ReactNode; lead?: string }) {
  return (
    <div className="px-1">
      <h1 id="runde-butikk" className="m-0 text-[26px] leading-tight font-bold tracking-tight">{children}</h1>
      {lead && <p className="m-0 mt-1 text-[14px] text-muted">{lead}</p>}
    </div>
  );
}

function Items({ shop: raw, cart: cartOf, onNext }: { shop: PortalShop; cart: string; onNext: () => void }) {
  const t = useT().live.butikk;
  const shop = useMyShop(raw, useClub().syntriq!.slug);
  const basket = fitBasket(useCart(cartOf).basket, shop.items, "naa");
  const count = basketCount(basket);
  if (!shop.items.length) return <Note>{t.round.nothing}</Note>;
  return (
    <>
      <ShopItems items={shop.items} basket={basket} onChange={(next) => setCart(cartOf, { occasion: "naa", basket: next })} />
      {count > 0 && (
        <StickyActionBar
          summary={
            <span className="flex flex-col" aria-live="polite">
              <span className="text-[12px] text-muted">{count === 1 ? t.cartOne : fmt(t.cart, { n: count })}</span>
              <b className="text-[18px] font-bold tabular">{formatPrice(basketTotal(basket, shop.items))}</b>
            </span>
          }
          action={<PillButton variant="green" size="lg" onClick={onNext}>{t.toCheckout}</PillButton>}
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
