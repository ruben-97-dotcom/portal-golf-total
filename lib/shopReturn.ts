/**
 * Betalte man for noe i butikken i SafeGolf, og måtte innom en annen side (Vipps, eller Stripe på PC), skal man tilbake til
 * SafeGolf og hullet man var på. Gjelder bare akkurat den betalingen, i dette vinduet. Sendes aldri noe sted.
 */
const KEY = "clubkey.tilbake.safegolf";

export function rememberReturn(payment: string, hole: number | null): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ payment, hole }));
  } catch {
    // Blokkert lagring: man havner på den vanlige siden for betaling.
  }
}

export function forgetReturn(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Ingenting å rydde.
  }
}

/** Adressen tilbake til SafeGolf, eller null når betalingen ikke kom derfra. */
export function returnPath(clubSlug: string, payment: string, cancelled: boolean): string | null {
  try {
    const r = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { payment?: unknown; hole?: unknown } | null;
    if (!payment || r?.payment !== payment) return null;
    const hole = Number.isInteger(r.hole) ? `&hull=${r.hole as number}` : "";
    return `/${clubSlug}/safegolf?betaling=${encodeURIComponent(payment)}${hole}${cancelled ? "&avbrutt=1" : ""}`;
  } catch {
    return null;
  }
}
