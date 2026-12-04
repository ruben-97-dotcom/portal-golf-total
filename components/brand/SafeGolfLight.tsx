/**
 * Trafikklyset fra SafeGolf-logoen (samme geometri som i public/brand/safegolf-liggende-*.svg), grønt lys nederst.
 * Brukes på SafeGolf-knappen i bunnmenyen. Fargene er SafeGolf-tokenene.
 */
export function SafeGolfLight({ height = 30 }: { height?: number }) {
  return (
    <svg viewBox="0 0 29 74" height={height} width={(height * 29) / 74} aria-hidden>
      <rect x="0" y="0" width="29" height="74" rx="14.5" fill="var(--sg-green-deep)" />
      <circle cx="14.5" cy="14.8" r="8.7" fill="var(--sg-paper)" fillOpacity="0.22" />
      <circle cx="14.5" cy="37" r="8.7" fill="var(--sg-paper)" fillOpacity="0.22" />
      <circle cx="14.5" cy="59.2" r="8.7" fill="var(--sg-signal)" />
    </svg>
  );
}
