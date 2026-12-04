import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Knappene i Clubkey. `primary`: marineblå (hovedhandlingen). `secondary`: hvit med kant.
 * 56 px høy og 16 px radius – store trykkflater som virker med hansker.
 */
export type ButtonVariant = "primary" | "secondary";

export function buttonClass(variant: ButtonVariant = "primary", extra = "") {
  const base = "inline-flex h-14 items-center justify-center gap-2.5 rounded-2xl px-6 text-[17px] font-bold transition active:scale-[0.98] disabled:opacity-60";
  const look = variant === "primary" ? "bg-navy text-white dark:bg-navy-ink dark:text-navy-deep" : "border border-line bg-surface text-ink";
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
