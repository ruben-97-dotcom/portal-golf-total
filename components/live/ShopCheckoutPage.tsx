"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { basketLines, basketTotal, changeQty } from "@/lib/domain/basket";
import { contactProblem, type PortalBooking } from "@/lib/domain/portal";
import { basketPrepMin, canCollectAsap, earliestPickup, fitBasket, itemsFor, occasionsIn, pickupPlaceFor, pickupSuggestions, pickupTooSoon, type PortalShop, type ShopOrder, type ShopPlace } from "@/lib/domain/shop";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { clearCart, setCart, useCart } from "@/lib/hooks/useCart";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { loadShop, QtyButtons, useMyShop } from "./LiveShopPage";
import { PickupField, pickupChip, pickupProblem, readPickup } from "./PickupTime";
import { ContactFields, LivePage, LoadGate, Note, OrderBar, PickupNumber, useLoad, useOrder, usePay, usePaymentMode, type PayFlow } from "./parts";

/** Kassen: se over, velg når det hentes, og betal (eller bestill, når klubben ikke tar betalt i appen). */
export function ShopCheckoutPage() {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live.butikk;
  // Prisene og lageret hentes på nytt her. Databasen sjekker dem en gang til når man kjøper.
  const [shop, reload] = useLoad(slug, () => loadShop(slug));
  const [mine, setMine] = useState<PortalBooking[]>([]);
  const [done, setDone] = useState<PortalBooking | null>(null);
  const now = useNow();
  useEffect(() => {
    let on = true;
    getServices().portal.mine(slug).then((l) => on && setMine(l ?? []), () => {});
    return () => {
      on = false;
    };
  }, [slug]);

  if (done?.order) {
    return (
      <LivePage title={s.done} lead={s.doneLead} back={`/${club.slug}`}>
        <PickupNumber order={done.order} />
        <GlassCard className="flex flex-col gap-2 p-4 text-[14px]">
          <b className="font-semibold">{done.title}</b>
          <span className="text-muted">{s.payAtClub}</span>
          <span className="text-muted">{s.follow}</span>
        </GlassCard>
        <PillLink href={`/${club.slug}`}>{s.toHome}</PillLink>
      </LivePage>
    );
  }
  return (
    <LivePage title={s.checkout} lead={s.checkoutLead} back={`/${club.slug}/butikk`}>
      <LoadGate of={shop} retry={reload}>
        {(data) => (now === undefined ? null : (
          <Checkout
            shop={data}
            mine={mine}
            now={now}
            onRejected={reload}
            onDone={setDone}
            empty={<PillLink href={`/${club.slug}/butikk`} className="self-start">{s.toShop}</PillLink>}
          />
        ))}
      </LoadGate>
    </LivePage>
  );
}

export interface PickupPlan {
  /** Hva hentingen gjelder, ved siden av overskriften. */
  title: string;
  moments: readonly { at: EpochMs; title: string }[];
  /** Kan man også velge «så fort den er klar»? */
  asap: boolean;
}

/** Selve kassen. Butikken i SafeGolf bruker den samme, med sin egen handlekurv (`cart`) og sin egen vei videre (`flow`). */
export function Checkout({ shop: raw, mine, now, onRejected, onDone, empty, place: soldAt = "clubkey", cart: cartKey, flow, plan }: {
  shop: PortalShop;
  mine: PortalBooking[];
  now: EpochMs;
  onRejected: () => void;
  onDone: (b: PortalBooking) => void;
  /** Veien tilbake til varene når kurven er tom. */
  empty: ReactNode;
  place?: ShopPlace;
  cart?: string;
  flow?: PayFlow;
  /** Butikken i SafeGolf vet når man er ved klubbhuset, og foreslår det i stedet for bookingene. */
  plan?: PickupPlan;
}) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live.butikk;
  const shop = useMyShop(raw, slug);
  const cartOf = cartKey ?? slug;
  const cart = useCart(cartOf);
  const mode = usePaymentMode();
  const pay = usePay(flow);
  const order = useOrder(onRejected);
  const [picked, setPicked] = useState<EpochMs | "asap" | "other" | null>(null);
  const [time, setTime] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (order.receipt) {
      clearCart(cartOf);
      onDone(order.receipt);
    }
  }, [order.receipt, onDone, cartOf]);

  const occasions = occasionsIn(shop.items);
  const occasion = occasions.find((o) => o === cart.occasion) ?? occasions[0];
  const items = occasion ? itemsFor(shop.items, occasion) : [];
  const basket = occasion ? fitBasket(cart.basket, shop.items, occasion) : {};
  const lines = basketLines(basket, items);
  if (!occasion || lines.length === 0) {
    return (
      <>
        <Note>{s.empty}</Note>
        {empty}
      </>
    );
  }

  const total = basketTotal(basket, items);
  const place = pickupPlaceFor(shop, basket);
  const changed = Object.entries(cart.basket).some(([id, qty]) => qty !== lines.find((l) => l.item.id === id)?.qty);
  const prepMin = basketPrepMin(items, basket);
  const earliest = earliestPickup(now, prepMin);
  const asap = canCollectAsap(items, basket) && (plan?.asap ?? true);
  // Portalen må ta imot klokkeslett til «nå» før det kan velges.
  const canPick = occasion !== "naa" || shop.pickTime;
  const suggestions = (plan?.moments ?? pickupSuggestions(mine, occasion, now)).filter((x) => !pickupTooSoon(x.at, now, prepMin));
  const choice = picked === "asap" && !asap ? null : picked;
  const chosen = choice ?? (occasion === "naa" && !(plan && suggestions.length) && asap ? "asap" : (suggestions[0]?.at ?? "other"));
  const pickupAt = chosen === "asap" ? null : chosen === "other" ? readPickup(time, occasion, now) : chosen;

  function send() {
    const missing = pickupProblem(pickupAt, occasion!, getServices().clock.now(), prepMin, s);
    const who = contactProblem(order.contact);
    const stop = missing ?? (who ? t.live.problem[who] : null);
    setProblem(stop);
    if (stop || pickupAt === undefined || !occasion) return;
    const draft: ShopOrder = { lines: lines.map((l) => ({ id: l.item.id, qty: l.qty })), totalNok: total, occasion: pickupAt === null ? "naa" : occasion, pickupAt, place: soldAt };
    const portal = getServices().portal;
    if (mode === "app") void pay.pay((back) => portal.payShop(slug, draft, { name: order.contact.name.trim(), phone: order.contact.phone.trim(), email: order.contact.email.trim() }, back));
    else void order.submit((c) => portal.orderShop(slug, draft, c));
  }

  const pick = (v: EpochMs | "asap" | "other") => {
    setPicked(v);
    setProblem(null);
  };
  return (
    <>
      {changed && <Note>{s.changed}</Note>}
      <SectionHeader title={s.order} />
      <GlassCard className="flex flex-col px-3">
        {lines.map(({ item, qty, sumNok }) => (
          <div key={item.id} className="flex items-center gap-3 border-b border-divider py-2">
            <span className="flex min-w-0 flex-1 flex-col">
              <b className="text-[15px] leading-tight font-semibold">{item.name}</b>
              <span className="text-[13px] text-muted tabular">{formatPrice(sumNok)}</span>
            </span>
            <QtyButtons name={item.name} qty={qty} max={item.max} onChange={(d) => setCart(cartOf, { occasion, basket: changeQty(basket, item.id, d, item.max) })} />
          </div>
        ))}
        <span className="flex justify-between py-3 text-[16px]">
          <span className="text-muted">{s.total}</span>
          <b className="font-bold tabular">{formatPrice(total)}</b>
        </span>
      </GlassCard>

      <SectionHeader title={s.pickup} aside={plan?.title ?? s.occasion[occasion]} className="mt-1" />
      <GlassCard className="flex flex-col gap-2 p-4 text-[14px]">
        {asap && (
          <button type="button" aria-pressed={chosen === "asap"} onClick={() => pick("asap")} className={pickupChip(chosen === "asap")}>
            <b className="font-semibold">{s.pickupAsap}</b>
            {prepMin > 0 && <span className="flex-none tabular">{fmt(s.about, { time: formatTime(earliest) })}</span>}
          </button>
        )}
        {!plan && suggestions.length > 0 && <span className="text-[13px] text-muted">{s.pickupBooked}</span>}
        {suggestions.map((x) => (
          <button key={x.at} type="button" aria-pressed={chosen === x.at} onClick={() => pick(x.at)} className={pickupChip(chosen === x.at)}>
            <b className="truncate font-semibold">{x.title}</b>
            <span className="flex-none tabular">{plan ? fmt(s.about, { time: formatTime(x.at) }) : `${formatDate(new Date(x.at), now, t.common)} ${formatTime(x.at)}`}</span>
          </button>
        ))}
        {canPick && (asap || suggestions.length > 0) && (
          <button type="button" aria-pressed={chosen === "other"} onClick={() => pick("other")} className={pickupChip(chosen === "other")}>
            <b className="font-semibold">{suggestions.length ? s.pickupOther : s.pickupChoose}</b>
          </button>
        )}
        {canPick && chosen === "other" && (
          <PickupField
            value={time}
            occasion={occasion}
            now={now}
            onChange={(v) => {
              setTime(v);
              setProblem(null);
            }}
          />
        )}
        {chosen === "asap" ? <span className="text-muted">{s.pickupNowText}</span> : prepMin > 0 && <span className="text-muted">{fmt(s.prep, { n: prepMin, time: formatTime(earliest) })}</span>}
        {place && <span className="text-muted">{fmt(s.pickAt, { place })}</span>}
      </GlassCard>

      <ContactFields
        value={order.contact}
        title={s.who}
        note={s.whoNote}
        onChange={(c) => {
          order.setContact(c);
          setProblem(null);
        }}
      />
      <OrderBar
        summary={formatPrice(total)}
        sub={mode === "app" ? (club.test ? t.live.pay.testMode : t.live.pay.toClub) : s.payAtClub}
        label={mode === "app" ? fmt(s.pay, { n: formatPrice(total) }) : s.orderNow}
        disabled={mode === undefined}
        busy={order.busy || pay.busy}
        error={problem ?? pay.error ?? order.error}
        onClick={send}
      />
      {pay.sheet}
    </>
  );
}
