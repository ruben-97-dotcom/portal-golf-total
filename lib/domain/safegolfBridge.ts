/**
 * Samtalen med SafeGolf-appen når den vises inne i Clubkey (components/live/SafeGolfEmbed.tsx).
 *
 * Clubkey eier den anonyme delingen. SafeGolf får bare den tilfeldige nøkkelen for runden, og bare mens det deles, så
 * «spill igjennom» virker. Ikke legg noe om personen, kontoen eller bookingene i meldingene.
 *   inn: safegolf:hei · safegolf:del (vil dele) · safegolf:butikk { hull }
 *   ut:  clubkey:deling { nokkel } (null når ingenting deles)
 */
export type FromSafeGolf = { type: "hello" } | { type: "share" } | { type: "shop"; hole: number | null };

export function parseSafeGolfMessage(data: unknown): FromSafeGolf | null {
  const d = (data && typeof data === "object" ? data : {}) as { type?: unknown; hull?: unknown };
  if (d.type === "safegolf:hei") return { type: "hello" };
  if (d.type === "safegolf:del") return { type: "share" };
  if (d.type === "safegolf:butikk") {
    const h = d.hull;
    return { type: "shop", hole: typeof h === "number" && Number.isInteger(h) && h >= 1 && h <= 36 ? h : null };
  }
  return null;
}

export const sharingMessage = (roundKey: string | null) => ({ type: "clubkey:deling" as const, nokkel: roundKey });

/** Adressen SafeGolf åpnes på: hullet man kom fra, ellers klubbens forside. */
export const safeGolfUrl = (app: string, hole: number | null): string => (hole ? `${app}/hull/${hole}` : app);
