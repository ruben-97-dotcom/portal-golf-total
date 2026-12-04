import Link from "next/link";
import type { ReactNode } from "react";

/** Lenke i appen, eller ut av appen (GolfBox) i ny fane. Samme utseende. */
export function ActionLink({ href, external = false, className, children, label }: { href: string; external?: boolean; className?: string; children: ReactNode; label?: string }) {
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} aria-label={label}>
      {children}
    </a>
  ) : (
    <Link href={href} className={className} aria-label={label}>
      {children}
    </Link>
  );
}
