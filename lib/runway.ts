/**
 * Plassen bildet får over skjermen, så det ligger bak klokka i Safari på iPhone (components/ui/FullScreen.tsx). Litt mer enn det
 * høyeste feltet Safari har der (62 piksler). SafeGolf tar imot høyst 120 (lib/kant.ts der).
 */
export const RUNWAY_PX = 80;
/** Og under skjermen: Safari har et felt på 59 piksler nederst, bak knappene sine, som ikke er med i `100lvh`. */
export const UNDER_PX = 80;

/**
 * Bare en vanlig fane på iPhone og iPad trenger det. Fra hjemskjermen og i appen går siden alt helt opp (da er `inset` over 0), og andre
 * nettlesere og telefonrammen på PC har ikke noe felt bak klokka. `standalone` finnes bare i Safari på iPhone og iPad.
 */
export function needsRunway(o: { standalone: unknown; framed: boolean; inset: number }): boolean {
  return o.standalone === false && !o.framed && o.inset === 0;
}
