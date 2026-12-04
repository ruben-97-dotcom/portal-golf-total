import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Knappene i Clubkey. `primary`: oransje aksent med svart tekst (hovedhandlingen, f.eks. «Logg inn med Vipps»).
 * `secondary`: kortflate med kant. 54 px høy og 16 px radius – store trykkflater som virker med hansker.
 */
export type ButtonVariant = "primary" | "secondary";

export function buttonClass(variant: ButtonVariant = "primary", extra = "") {
  const base = "inline-flex h-[54px] items-center justify-center gap-2.5 rounded-2xl px-6 text-[17px] font-bold transition active:scale-[0.98] disabled:opacity-60";
  const look = variant === "primary" ? "bg-accent text-on-accent" : "border border-line bg-surface text-ink";
  return `${base} ${look} ${extra}`;
}

export function PrimaryButton({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return <button type="button" {...props} className={buttonClass(variant, className)} />;
}

export function PrimaryLink({ href, variant = "primary", className = "", children }: { href: string; variant?: ButtonVariant; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, className)}>
      {children}
    </Link>
  );
}
