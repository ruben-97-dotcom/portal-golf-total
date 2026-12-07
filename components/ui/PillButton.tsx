import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Knappene i Clubkey er runde piller.
 *  - `white`: hvit med mørk tekst («Kjøp», «Book», «Fyll på»).
 *  - `green`: signalgrønn med mørkegrønn tekst (hovedhandlingen: «Book 19:00», «Hent bøtte»).
 *  - `gold`: gull, BARE for kjøp av pakker og klippekort.
 *  - `glass`: frostet glass («Logg inn» over bildet, «Fyll på» på grønt).
 *  - `vipps`: Vipps-oransje («Logg inn med Vipps», «Betal med Vipps»).
 * Størrelser: `sm` 34 px (på bildefliser), `md` 44 px, `lg` 54 px (den faste linja nederst).
 * Eldre navn: `primary` og `photo` = white, `soft` = glass.
 */
export type PillVariant = "white" | "green" | "gold" | "glass" | "vipps" | "primary" | "photo" | "soft";
export type PillSize = "xs" | "sm" | "md" | "lg";

const SIZE: Record<PillSize, string> = {
  xs: "min-h-8 px-4 text-[13px]",
  sm: "min-h-[34px] px-3.5 text-[13px]",
  md: "min-h-11 px-5 text-[15px]",
  lg: "min-h-[54px] px-6 text-[16px]",
};
const LOOK: Record<PillVariant, string> = {
  white: "bg-white text-on-white",
  primary: "bg-white text-on-white",
  photo: "bg-white text-on-white",
  green: "bg-sg-signal text-sg-green-deep",
  gold: "bg-gold text-gold-ink !font-extrabold",
  glass: "glass text-white",
  soft: "glass text-white",
  vipps: "bg-vipps text-on-vipps",
};

export function pillClass(variant: PillVariant = "white", size: PillSize = "md", extra = "") {
  return `inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-bold transition active:scale-[0.97] disabled:opacity-60 ${SIZE[size]} ${LOOK[variant]} ${extra}`;
}

export function PillButton({
  variant = "white",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: PillVariant; size?: PillSize }) {
  return <button type="button" {...props} className={pillClass(variant, size, className)} />;
}

export function PillLink({
  href,
  variant = "white",
  size = "md",
  className = "",
  children,
  label,
}: {
  href: string;
  variant?: PillVariant;
  size?: PillSize;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  return (
    <Link href={href} aria-label={label} className={pillClass(variant, size, className)}>
      {children}
    </Link>
  );
}
