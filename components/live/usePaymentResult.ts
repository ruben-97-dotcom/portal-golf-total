"use client";
import { useEffect, useState } from "react";
import { BookingRejected, type PaymentStatus, type PortalBookingType } from "@/lib/domain/portal";
import type { ShopOrderInfo } from "@/lib/domain/shop";
import { clearCart } from "@/lib/hooks/useCart";
import { getServices } from "@/lib/services";

const POLL_MS = 3000;
/** Stripe-siden er åpen i 35 minutter. */
const GIVE_UP_MS = 35 * 60_000;

export interface PaymentResult {
  state: PaymentStatus | "checking" | "error";
  /** Koden til ballmaskinen. */
  code: string | null;
  order: ShopOrderInfo | null;
  /** Hva som ble kjøpt, når kjøpet ligger på denne telefonen. */
  type: PortalBookingType | null;
  /** Bookingen ligger på denne telefonen. */
  known: boolean;
}
const CHECKING: PaymentResult = { state: "checking", code: null, order: null, type: null, known: true };

/** Spør serveren til betalingen er avgjort (serveren spør Stripe). `cart` er handlekurven som tømmes når det er betalt. */
export function usePaymentResult(slug: string, id: string, cancelled: boolean, cart: string = slug): PaymentResult {
  const [result, setResult] = useState(CHECKING);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let on = true;
    const { portal, clock } = getServices();
    const started = clock.now();
    setResult(CHECKING);
    async function check() {
      try {
        const got = await portal.paymentStatus(id);
        let status = got.status;
        if (!on) return;
        // Man gikk tilbake uten å betale: slipp varene i butikken, så andre kan kjøpe dem.
        if (status === "venter" && cancelled) status = (await portal.releaseShop(slug, got.bookingId).catch(() => null)) ?? status;
        if (!on) return;
        setResult((r) => ({ ...r, state: status === "venter" && cancelled ? "avbrutt" : status }));
        if (status === "betalt") {
          const mine = (await portal.mine(slug).catch(() => null))?.find((b) => b.id === got.bookingId);
          if (!on) return;
          setResult({ state: status, known: !!mine, code: mine?.code ?? null, order: mine?.order ?? null, type: mine?.type ?? null });
          if (mine?.type === "butikk") clearCart(cart);
        }
        if (status !== "venter" || cancelled) return;
      } catch (e) {
        if (!on) return;
        setResult((r) => ({ ...r, state: "error" }));
        if (e instanceof BookingRejected) return;
      }
      if (clock.now() - started < GIVE_UP_MS) timer = setTimeout(check, POLL_MS);
    }
    void check();
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [id, slug, cancelled, cart]);
  return result;
}
