"use client";
import { useEffect, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { basketLines, basketTotal, changeQty } from "@/lib/domain/basket";
import { contactProblem, isoDate, osloTime, parseClock, type PortalBooking } from "@/lib/domain/portal";
import { fitBasket, itemsFor, occasionsIn, pickupPlaceFor, pickupSuggestions, type PortalShop, type ShopOrder } from "@/lib/domain/shop";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { clearCart, setCart, useCart } from "@/lib/hooks/useCart";
import { useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { loadShop, QtyButtons, useMyShop } from "./LiveShopPage";
import { ContactFields, LivePage, LoadGate, Note, OrderBar, PickupNumber, useLoad, useOrder, usePay, usePaymentMode } from "./parts";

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
        <PillLink href={`/${club.slug}/meg/bookinger`}>{t.live.seeMine}</PillLink>
      </LivePage>
    );
  }
  return (
    <LivePage title={s.checkout} lead={s.checkoutLead} back={`/${club.slug}/butikk`}>
      <LoadGate of={shop} retry={reload}>
        {(data) => (now === undefined ? null : <Checkout shop={data} mine={mine} now={now} onRejected={reload} onDone={setDone} />)}
      </LoadGate>
    </LivePage>
  );
}

function Checkout({ shop: raw, mine, now, onRejected, onDone }: { shop: PortalShop; mine: PortalBooking[]; now: EpochMs; onRejected: () => void; onDone: (b: PortalBooking) => void }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live.butikk;
  const shop = useMyShop(raw, slug);
  const cart = useCart(slug);
  const mode = usePaymentMode();
  const pay = usePay();
  const order = useOrder(onRejected);
  const [picked, setPicked] = useState<EpochMs | "other" | null>(null);
  const [time, setTime] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (order.receipt) {
      clearCart(slug);
      onDone(order.receipt);
    }
  }, [order.receipt, onDone, slug]);

  const occasions = occasionsIn(shop.items);
  const occasion = occasions.find((o) => o === cart.occasion) ?? occasions[0];
  const items = occasion ? itemsFor(shop.items, occasion) : [];
  const basket = occasion ? fitBasket(cart.basket, shop.items, occasion) : {};
  const lines = basketLines(basket, items);
  if (!occasion || lines.length === 0) {
    return (
      <>
        <Note>{s.empty}</Note>
        <PillLink href={`/${club.slug}/butikk`} className="self-start">{s.toShop}</PillLink>
      </>
    );
  }

  const total = basketTotal(basket, items);
  const place = pickupPlaceFor(shop, basket);
  const changed = Object.entries(cart.basket).some(([id, qty]) => qty !== lines.find((l) => l.item.id === id)?.qty);
  const suggestions = pickupSuggestions(mine, occasion, now);
  const choice = picked ?? suggestions[0]?.at ?? "other";
  const [day = "", clock = ""] = time.split("T");
  const minutes = parseClock(clock.slice(0, 5));
  const pickupAt = occasion === "naa" ? null : choice === "other" ? (day && minutes !== null ? osloTime(day, minutes) : undefined) : choice;

  function send() {
    const missing = pickupAt === undefined ? s.pickupMissing : pickupAt !== null && pickupAt <= getServices().clock.now() ? s.pickupPassed : null;
    const who = contactProblem(order.contact);
    const stop = missing ?? (who ? t.live.problem[who] : null);
    setProblem(stop);
    if (stop || pickupAt === undefined || !occasion) return;
    const draft: ShopOrder = { lines: lines.map((l) => ({ id: l.item.id, qty: l.qty })), totalNok: total, occasion, pickupAt };
    const portal = getServices().portal;
    if (mode === "app") void pay.pay((back) => portal.payShop(slug, draft, { name: order.contact.name.trim(), phone: order.contact.phone.trim(), email: order.contact.email.trim() }, back));
    else void order.submit((c) => portal.orderShop(slug, draft, c));
  }

  const chip = (on: boolean) => `flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[16px] px-3.5 text-left text-[14px] ${on ? "bg-white text-on-white" : "bg-white/10 text-white"}`;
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
            <QtyButtons name={item.name} qty={qty} max={item.max} onChange={(d) => setCart(slug, { occasion, basket: changeQty(basket, item.id, d, item.max) })} />
          </div>
        ))}
        <span className="flex justify-between py-3 text-[16px]">
          <span className="text-muted">{s.total}</span>
          <b className="font-bold tabular">{formatPrice(total)}</b>
        </span>
      </GlassCard>

      <SectionHeader title={s.pickup} aside={s.occasion[occasion]} className="mt-1" />
      <GlassCard className="flex flex-col gap-2 p-4 text-[14px]">
        {occasion === "naa" ? (
          <>
            <b className="font-semibold">{s.pickupNow}</b>
            <span className="text-muted">{s.pickupNowText}</span>
          </>
        ) : (
          <>
            {suggestions.length > 0 && (
              <>
                <span className="text-[13px] text-muted">{s.pickupBooked}</span>
                {suggestions.map((x) => (
                  <button key={x.at} type="button" aria-pressed={choice === x.at} onClick={() => setPicked(x.at)} className={chip(choice === x.at)}>
                    <b className="truncate font-semibold">{x.title}</b>
                    <span className="flex-none tabular">{formatDate(new Date(x.at), now, t.common)} {formatTime(x.at)}</span>
                  </button>
                ))}
                <button type="button" aria-pressed={choice === "other"} onClick={() => setPicked("other")} className={chip(choice === "other")}>
                  <b className="font-semibold">{s.pickupOther}</b>
                </button>
              </>
            )}
            {choice === "other" && (
              <label className="flex flex-col gap-1 text-[13px] text-muted">
                {s.pickupTime}
                <input
                  type="datetime-local"
                  value={time}
                  min={`${isoDate(new Date(now))}T00:00`}
                  onChange={(e) => {
                    setTime(e.target.value);
                    setProblem(null);
                  }}
                  className="h-12 w-full min-w-0 rounded-[14px] border border-white/16 bg-white/10 px-3.5 text-[16px] text-white outline-none focus:border-sg-signal"
                />
              </label>
            )}
          </>
        )}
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
    </>
  );
}
