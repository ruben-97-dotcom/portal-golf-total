/**
 * En enkel handlekurv: antall per vare-id. Brukes til mat og drikke som legges i golfbilen sammen med bookingen.
 * Ren logikk, ingen React. Kurven er uforanderlig: hver endring gir en ny.
 */
export type Basket = Readonly<Record<string, number>>;

/** Flest av én vare per bestilling (en golfbil har ikke plass til mer). */
export const MAX_PER_ITEM = 9;

/** Legg til (delta > 0) eller trekk fra (delta < 0). Antall holdes mellom 0 og maks; 0 fjerner varen. */
export function changeQty(basket: Basket, id: string, delta: number, max = MAX_PER_ITEM): Basket {
  const n = Math.min(max, Math.max(0, (basket[id] ?? 0) + delta));
  const next: Record<string, number> = { ...basket };
  if (n === 0) delete next[id];
  else next[id] = n;
  return next;
}

/** Antall varer totalt. */
export function basketCount(basket: Basket): number {
  return Object.values(basket).reduce((sum, n) => sum + n, 0);
}

/** Linjene i samme rekkefølge som varelista, med sum per linje. Ukjente id-er hoppes over. */
export function basketLines<T extends { id: string; priceNok: number }>(basket: Basket, items: readonly T[]) {
  return items.filter((it) => (basket[it.id] ?? 0) > 0).map((item) => ({ item, qty: basket[item.id]!, sumNok: basket[item.id]! * item.priceNok }));
}

/** Totalpris for kurven. */
export function basketTotal(basket: Basket, items: readonly { id: string; priceNok: number }[]): number {
  return basketLines(basket, items).reduce((sum, l) => sum + l.sumNok, 0);
}
