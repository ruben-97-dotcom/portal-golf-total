"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconClose } from "@/components/ui/icons";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import type { EmbeddedPayment } from "@/lib/services/types";

/**
 * Betalingen vist inne i appen, så man slipper å gå til Stripe. Skjemaet er Stripe sitt eget (i en ramme derfra), så
 * kortnummeret kommer aldri innom Clubkey. Vipps og lignende må fortsatt åpnes, og sender kunden tilbake etterpå.
 * `onDone`: betalingen er sendt, og serveren avgjør om den gikk gjennom. `onClose`: kunden lukket uten å betale.
 */
export function StripeSheet({ slug, id, payment, onDone, onClose }: { slug: string; id: string; payment: EmbeddedPayment; onDone: () => void; onClose: () => void }) {
  const t = useT().live;
  const s = t.pay.sheet;
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [closing, setClosing] = useState(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  const { clientSecret, publicKey, account } = payment;
  useEffect(() => {
    // Et eget element per forsøk: React kan starte effekten to ganger, og Stripe vil ha et tomt sted.
    const spot = document.createElement("div");
    box.current?.append(spot);
    let gone = false;
    let page: { destroy: () => void } | null = null;
    void (async () => {
      try {
        const { loadStripe } = await import("@stripe/stripe-js/pure");
        // Ingen sporing av hvordan man bruker siden rundt betalingen (kan bare settes før første lasting).
        if (!loaded) loadStripe.setLoadParameters({ advancedFraudSignals: false });
        loaded = true;
        const stripe = await loadStripe(publicKey, { stripeAccount: account, locale: "nb" });
        if (gone) return;
        const p = await stripe!.createEmbeddedCheckoutPage({ clientSecret, onComplete: () => done.current() });
        if (gone) return p.destroy();
        page = p;
        p.mount(spot);
        setState("ready");
      } catch (e) {
        console.error(e);
        if (!gone) setState("failed");
      }
    })();
    return () => {
      gone = true;
      page?.destroy();
      spot.remove();
    };
  }, [clientSecret, publicKey, account]);

  async function close() {
    if (closing) return;
    setClosing(true);
    const { portal } = getServices();
    try {
      const got = await portal.paymentStatus(id);
      // Varene slippes, så andre kan kjøpe dem. Ble det betalt i siste liten, sier serveren fra.
      const status = got.status === "venter" ? await portal.releaseShop(slug, got.bookingId) : got.status;
      if (status && status !== "venter" && status !== "avbrutt") return onDone();
    } catch {
      // Uten nett slipper serveren varene selv når betalingen går ut.
    }
    onClose();
  }

  const focus = useRef<HTMLDivElement>(null);
  useEffect(() => focus.current?.focus(), []);
  return createPortal(
    <div
      ref={focus}
      role="dialog"
      aria-modal
      aria-label={s.title}
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && void close()}
      className="fixed inset-0 z-50 flex flex-col bg-white text-on-white"
      style={{ outline: "none", paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-black/10 py-1 pr-2 pl-5">
        <b className="text-[17px] font-bold">{s.title}</b>
        <button type="button" onClick={() => void close()} disabled={closing} aria-label={s.close} className="grid h-12 w-12 place-items-center rounded-full disabled:opacity-40">
          <IconClose size={22} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        {state !== "ready" && (
          <p role={state === "failed" ? "alert" : "status"} className="m-0 px-5 py-8 text-center text-[15px]">
            {state === "failed" ? fmt(s.failed, { close: s.close.toLowerCase() }) : t.pay.opening}
          </p>
        )}
        <div ref={box} />
      </div>
    </div>,
    document.body,
  );
}
let loaded = false;
