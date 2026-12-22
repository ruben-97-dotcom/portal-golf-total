"use client";
import { useEffect, useRef, useState } from "react";
import { PillButton } from "@/components/ui/PillButton";
import { chime, ORDER_READY, unlockSound } from "@/lib/chime";
import type { PortalBooking } from "@/lib/domain/portal";
import { followedOrders, readyOrders } from "@/lib/domain/shop";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { PickupNumber } from "./parts";

const POLL_MS = 15_000;

/**
 * Beskjeden «Klar til henting» med hentenummeret, uansett hvor i appen man er. Følger med bare så lenge telefonen har
 * en bestilling som ikke er hentet. TODO(push): når appen er lukket, trengs push-varsler (kommer med App Store-appen).
 */
export function OrderReadyAlert({ slug }: { slug: string }) {
  const s = useT().live.butikk;
  const [ready, setReady] = useState<PortalBooking[]>([]);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const told = useRef(new Set<string>());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let on = true;
    let run = 0;
    const portal = getServices().portal;
    async function check() {
      clearTimeout(timer);
      const id = ++run;
      let again = true;
      try {
        const list = (await portal.mine(slug)) ?? [];
        if (!on || id !== run) return;
        const now = readyOrders(list);
        // Angrer klubben, og sier klar på nytt, får man beskjed på nytt.
        const ids = new Set(now.map((b) => b.id));
        told.current.forEach((b) => !ids.has(b) && told.current.delete(b));
        setClosed((c) => new Set([...c].filter((b) => ids.has(b))));
        if (now.some((b) => !told.current.has(b.id))) {
          chime(ORDER_READY);
          navigator.vibrate?.([200, 100, 200]);
        }
        ids.forEach((b) => told.current.add(b));
        setReady(now);
        again = followedOrders(list).length > 0;
      } catch {
        // Dårlig nett: prøv igjen om litt.
      }
      if (on && id === run && again && document.visibilityState === "visible") timer = setTimeout(check, POLL_MS);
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

  const order = ready.find((b) => !closed.has(b.id));
  if (!order) return null;
  return (
    <div role="alertdialog" aria-modal aria-labelledby="klar-tittel" className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-5">
      <div className="flex w-full max-w-[360px] flex-col gap-3 rounded-[26px] border border-glass-border bg-bg p-5 text-center shadow-tabbar">
        <h2 id="klar-tittel" className="m-0 text-[24px] font-bold">{s.ready}</h2>
        <PickupNumber order={order.order!} />
        <p className="m-0 text-[14px]">{order.title}</p>
        <p className="m-0 text-[13px] text-muted">{s.readyText}</p>
        <PillButton autoFocus size="lg" onClick={() => setClosed((c) => new Set(c).add(order.id))}>{s.readyOk}</PillButton>
      </div>
    </div>
  );
}
