/**
 * Clubkey-ordmerket. Clubkey har ingen endelig logo ennå: dette er ETT sted å bytte den.
 * Nøytral og diskret – inne i en klubb er Clubkey avsenderen («Levert av Clubkey»), ikke hovedpersonen.
 */
export function ClubkeyLogo({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex items-baseline font-bold tight select-none ${className}`}
      style={{ fontSize: size, lineHeight: 1 }}
      aria-label="Clubkey"
      role="img"
    >
      <span aria-hidden>Club</span>
      <span aria-hidden className="text-accent">key</span>
    </span>
  );
}
