"use client";
import { useSyncExternalStore } from "react";
import type { Basket } from "@/lib/domain/basket";
import type { Occasion } from "@/lib/domain/shop";

/** Handlekurven i butikken, per klubb. Lever til appen lukkes. `occasion` null = ikke valgt ennå. */
export interface Cart {
  occasion: Occasion | null;
  basket: Basket;
}
const EMPTY: Cart = { occasion: null, basket: {} };
const carts = new Map<string, Cart>();
const listeners = new Set<() => void>();
const key = (slug: string) => `clubkey.kurv.${slug}`;

function read(slug: string): Cart {
  let c = carts.get(slug);
  if (!c) {
    try {
      c = { ...EMPTY, ...(JSON.parse(sessionStorage.getItem(key(slug)) ?? "{}") as Partial<Cart>) };
    } catch {
      c = EMPTY;
    }
    carts.set(slug, c);
  }
  return c;
}

export function setCart(slug: string, cart: Cart) {
  carts.set(slug, cart);
  try {
    sessionStorage.setItem(key(slug), JSON.stringify(cart));
  } catch {
    // Blokkert lagring: kurven lever i minnet.
  }
  listeners.forEach((cb) => cb());
}
export const clearCart = (slug: string) => setCart(slug, { occasion: read(slug).occasion, basket: {} });

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
export function useCart(slug: string): Cart {
  return useSyncExternalStore(subscribe, () => read(slug), () => EMPTY);
}
