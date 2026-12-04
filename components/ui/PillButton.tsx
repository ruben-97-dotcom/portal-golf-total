import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Knappene i Clubkey er runde piller.
 *  - `primary`: svart med hvit tekst (hovedhandlingen, f.eks. «Kjøp» og «Logg inn med Vipps»).
 *  - `photo`: hvit med mørk tekst, på flyfotoet («Logg inn»).
 *  - `soft`: --ck-soft med mørk tekst (andre valg).
 * Størrelser: `md` 44 px (minste trykkflate), `lg` 52 px (hovedknapper på undersidene).
 */
export type PillVariant = "primary" | "photo" | "soft";
export type PillSize = "sm" | "md" | "lg";

const SIZE: Record<PillSize, string> = {
  sm: "h-10 px-4 text-[14px]",
  md: "h-11 px-[18px] text-[15px]",
  lg: "h-[52px] px-6 text-[17px]",
};
const LOOK: Record<PillVariant, string> = {
  primary: "bg-ink text-on-ink",
  photo: "bg-on-photo text-on-photo-ink",
  soft: "bg-soft text-ink",
};

export function pillClass(variant: PillVariant = "primary", size: PillSize = "lg", extra = "") {
  return `inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-bold transition active:scale-[0.97] disabled:opacity-60 ${SIZE[size]} ${LOOK[variant]} ${extra}`;
}

export function PillButton({
  variant = "primary",
  size = "lg",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: PillVariant; size?: PillSize }) {
  return <button type="button" {...props} className={pillClass(variant, size, className)} />;
}

export function PillLink({
  href,
  variant = "primary",
  size = "lg",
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
