/**
 * Trafikklyset fra SafeGolf (clubkey-design/ikoner/safegolf-trafikklys.svg): mørk kapsel, to slukkede lys og
 * grønt lys nederst. På SafeGolf-knappen i bunnmenyen, i SafeGolf-boksen og i SafeGolf-radene. Fargene er tokenene.
 */
export function SafeGolfLight({ height = 26 }: { height?: number }) {
  return (
    <svg viewBox="0 0 18 32" height={height} width={(height * 18) / 32} aria-hidden>
      <rect x="0.5" y="0.5" width="17" height="31" rx="8.5" fill="var(--sg-green-deep)" stroke="var(--sg-border)" />
      <circle cx="9" cy="8" r="3.4" fill="var(--sg-border)" />
      <circle cx="9" cy="16" r="3.4" fill="var(--sg-border)" />
      <circle cx="9" cy="24" r="3.4" fill="var(--sg-signal)" />
    </svg>
  );
}
