"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { IconBag, IconCheck, IconClose } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { chime, ORDER_READY, unlockSound } from "@/lib/chime";
import type { PortalBooking } from "@/lib/domain/portal";
import { bubbleOrders, followedOrders, ORDER_STEPS, orderStep, type ShopOrderInfo } from "@/lib/domain/shop";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate, formatTime } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { ChangePickup } from "./PickupTime";
import { OrderFeedbackForm, useOrderFeedback } from "./OrderFeedback";
import { PickupNumber } from "./parts";

const POLL_MS = 15_000;
/** Mens betalingen avgjøres: boblen skal komme med en gang man er tilbake fra Stripe. */
const POLL_PAYING_MS = 4_000;
const SIZE = 64;
const EDGE = 12;
type Order = PortalBooking & { order: ShopOrderInfo };

/**
 * Bestillingen i butikken som en boble på siden, uansett hvor i appen man er. Den kan flyttes, sier fra når maten er klar,
 * og spør om tilbakemelding når den er hentet. Når kunden avslutter, forsvinner den, og kjøpet står under «Bookinger og
 * kjøp». TODO(push): når appen er lukket, trengs push-varsler (kommer med App Store-appen).
 */
export function OrderBubble({ slug }: { slug: string }) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [now, setNow] = useState<EpochMs>(0);
  const [open, setOpen] = useState(false);
  /** Siste kjente steg per bestilling, så man får beskjed én gang når det skjer noe. */
  const seen = useRef(new Map<string, string>());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let on = true;
    let run = 0;
    const { portal, clock } = getServices();
    async function check() {
      clearTimeout(timer);
      const id = ++run;
      let wait = POLL_MS;
      let again = true;
      try {
        const list = (await portal.mine(slug)) ?? [];
        if (!on || id !== run) return;
        const time = clock.now();
        const next = bubbleOrders(list, time);
        const was = seen.current;
        const ready = next.some((b) => b.order.status === "klar" && was.get(b.id) !== "klar");
        const collected = next.some((b) => b.order.status === "hentet" && was.has(b.id) && was.get(b.id) !== "hentet");
        // Angrer klubben, og sier klar på nytt, får man beskjed på nytt.
        seen.current = new Map(next.map((b) => [b.id, b.order.status]));
        if (ready) {
          chime(ORDER_READY);
          navigator.vibrate?.([200, 100, 200]);
        }
        if (ready || collected) setOpen(true);
        if (!next.length) setOpen(false);
        setNow(time);
        setOrders(next);
        const followed = followedOrders(list);
        again = followed.length > 0;
        if (followed.some((b) => b.order!.status === "venter")) wait = POLL_PAYING_MS;
      } catch {
        // Dårlig nett: prøv igjen om litt.
      }
      if (on && id === run && again && document.visibilityState === "visible") timer = setTimeout(check, wait);
    }
    const onVisible = () => document.visibilityState === "visible" && void check();
    const unlock = () => void unlockSound();
    void check();
    const stop = portal.subscribe(() => void check());
    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("click", unlock, { once: true });
    return () => {
      on = false;
      clearTimeout(timer);
      stop();
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("click", unlock);
    };
  }, [slug]);

  if (!orders.length) return null;
  return open ? <Panel orders={orders} now={now} slug={slug} onHide={() => setOpen(false)} /> : <Bubble orders={orders} onOpen={() => setOpen(true)} />;
}

/** Hvor boblen ligger: hvilken side, og hvor langt ned (0–1 av skjermen). Huskes så lenge appen er åpen. */
let spot = { right: true, y: 0.66 };

function Bubble({ orders, onOpen }: { orders: Order[]; onOpen: () => void }) {
  const s = useT().live.butikk.bubble;
  const [place, setPlace] = useState(spot);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const from = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null);
  const first = orders[0]!;
  const step = orderStep(first.order);

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    from.current = { x: e.clientX, y: e.clientY, dx: e.clientX - box.left, dy: e.clientY - box.top, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const f = from.current;
    if (!f) return;
    // Et lite rykk i fingeren er et trykk, ikke en flytting.
    if (!f.moved && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 8) return;
    f.moved = true;
    const fit = (v: number, max: number) => Math.min(Math.max(v, EDGE), max - SIZE - EDGE);
    setDrag({ x: fit(e.clientX - f.dx, window.innerWidth), y: fit(e.clientY - f.dy, window.innerHeight) });
  };
  const up = () => {
    if (from.current?.moved && drag) {
      spot = { right: drag.x + SIZE / 2 > window.innerWidth / 2, y: drag.y / window.innerHeight };
      setPlace(spot);
    }
    setDrag(null);
  };
  const click = () => {
    const moved = from.current?.moved;
    from.current = null;
    if (!moved) onOpen();
  };

  const calm = step === "mottatt" || step === "gjores";
  return (
    <button
      type="button"
      aria-label={fmt(s.open, { n: first.order.nr, status: s.short[step] })}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        from.current = null;
        setDrag(null);
      }}
      onClick={click}
      className={`fixed z-40 flex touch-none flex-col items-center gap-1 select-none ${drag ? "" : "transition-[top] duration-200"}`}
      style={drag ? { left: drag.x, top: drag.y, width: SIZE } : { [place.right ? "right" : "left"]: EDGE, top: `clamp(${EDGE}px, ${place.y * 100}dvh, calc(100dvh - 190px))`, width: SIZE }}
    >
      <span className={`relative grid h-16 w-16 place-items-center rounded-full border-2 shadow-tabbar ${calm ? "border-sg-signal bg-bg text-white" : "border-white bg-sg-signal text-sg-green-deep"}`}>
        <span className="flex flex-col items-center leading-none">
          <IconBag size={20} strokeWidth={2} />
          <b className="mt-0.5 text-[17px] font-bold tabular">{first.order.nr}</b>
        </span>
        {orders.length > 1 && <i className="absolute -top-1 -right-1 grid h-6 min-w-6 place-items-center rounded-full bg-white px-1 text-[12px] font-bold text-on-white not-italic">{orders.length}</i>}
      </span>
      <span aria-live="polite" className="max-w-[92px] rounded-full bg-tabbar px-2 py-1 text-center text-[11px] leading-tight font-semibold whitespace-nowrap text-white">{s.short[step]}</span>
    </button>
  );
}

function Panel({ orders, now, slug, onHide }: { orders: Order[]; now: EpochMs; slug: string; onHide: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const hide = useRef(onHide);
  useEffect(() => {
    hide.current = onHide;
  });
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && hide.current();
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-5" onClick={(e) => e.target === e.currentTarget && onHide()}>
      <div ref={box} role="dialog" aria-modal tabIndex={-1} aria-labelledby={`bestilling-${orders[0]!.id}`} className="flex w-full max-w-[360px] flex-col gap-3" style={{ outline: "none" }}>
        {orders.map((b) => (
          <OrderCard key={b.id} booking={b} now={now} slug={slug} onHide={onHide} />
        ))}
      </div>
    </div>
  );
}

function OrderCard({ booking: b, now, slug, onHide }: { booking: Order; now: EpochMs; slug: string; onHide: () => void }) {
  const t = useT();
  const s = t.live.butikk;
  const o = b.order;
  const step = orderStep(o);
  const at = ORDER_STEPS.indexOf(step);
  const feedback = useOrderFeedback(slug, b.id);
  const collected = step === "hentet";
  return (
    <section className="flex flex-col gap-3 rounded-[26px] border border-glass-border bg-bg p-5 text-center shadow-tabbar">
      <div className="flex items-center gap-2">
        <span className="w-11" />
        <h2 id={`bestilling-${b.id}`} className="m-0 flex-1 text-[21px] leading-tight font-bold">{s.bubble.title[step]}</h2>
        {/* Krysset lukker boblen for godt når bestillingen er hentet. Ellers legger det den bare ned igjen. */}
        <button type="button" aria-label={collected ? s.bubble.close : s.bubble.minimize} disabled={feedback.busy} onClick={collected ? () => void feedback.finish() : onHide} className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-muted">
          <IconClose size={22} />
        </button>
      </div>
      <ol className="m-0 grid list-none grid-cols-4 gap-1 p-0 text-[11px]">
        {ORDER_STEPS.map((x, i) => (
          <li key={x} aria-current={i === at ? "step" : undefined} className={`flex flex-col items-center gap-1 ${i <= at ? "font-semibold text-white" : "text-faint"}`}>
            <span className={`h-1.5 w-full rounded-full ${i <= at ? "bg-sg-signal" : "bg-white/16"}`} />
            {s.bubble.steps[x]}
          </li>
        ))}
      </ol>
      {collected ? (
        <p className="m-0 flex items-center justify-center gap-1.5 text-[13px] text-muted">
          <IconCheck size={16} />
          {fmt(s.orderNr, { n: o.nr })}
        </p>
      ) : (
        <PickupNumber order={o} />
      )}
      <OrderLines booking={b} />
      {collected ? (
        <OrderFeedbackForm of={feedback} label={s.feedback.finish} onDone={() => {}} />
      ) : (
        <>
          <p className="m-0 text-[13px] text-muted">
            {o.pickupAt !== null && `${fmt(s.bubble.when, { when: `${formatDate(new Date(o.pickupAt), now, t.common).toLowerCase()} ${formatTime(o.pickupAt)}` })}. `}
            {o.readyAbout !== null && step !== "klar" && `${fmt(s.readyAbout, { time: formatTime(o.readyAbout) })} `}
            {s.bubble.text[step as keyof typeof s.bubble.text]}
          </p>
          {o.change && <ChangePickup slug={slug} booking={b} now={now} />}
          <PillButton size="lg" onClick={onHide}>{step === "klar" ? s.readyOk : s.bubble.minimize}</PillButton>
        </>
      )}
    </section>
  );
}

/** Det som er bestilt. Sender ikke portalen linjene ennå, brukes tittelen. */
export function OrderLines({ booking: b }: { booking: Order }) {
  if (!b.order.lines.length) return <p className="m-0 text-[14px]">{b.title}</p>;
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-left text-[14px]">
      {b.order.lines.map((l, i) => (
        <li key={i} className="flex gap-2">
          <span className="w-6 flex-none text-muted tabular">{l.qty} ×</span>
          <span>
            {l.name}
            {l.menu && <span className="text-muted"> ({l.menu})</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
