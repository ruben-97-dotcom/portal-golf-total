import type { ComponentType, ReactNode } from "react";
import { ActionLink } from "./ActionLink";

/**
 * Lenkerad uten kort: ikonflis (34 px, glass) til venstre, tittel (og undertekst), og et tegn til høyre (↗ eller ›).
 * Minst 48 px høy. `divider` gir en tynn linje over (startid-raden på forsiden).
 */
export function LinkRow({
  href,
  external,
  icon: Icon,
  title,
  sub,
  trailing,
  divider = false,
  onDark = false,
}: {
  href: string;
  external?: boolean;
  icon: ComponentType<{ size?: number }>;
  title: string;
  sub?: string;
  trailing: ReactNode;
  divider?: boolean;
  /** Ikonflisen på en --ck-soft-flate: bruk arkets farge i stedet. */
  onDark?: boolean;
}) {
  return (
    <div className={divider ? "border-t border-divider pt-1" : undefined}>
      <ActionLink href={href} external={external} className="flex min-h-12 items-center gap-3 py-1.5 transition active:opacity-70">
        <span className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] text-white ${onDark ? "bg-glass-soft" : "bg-glass-soft"}`}>
          <Icon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] leading-tight font-semibold text-white">{title}</span>
          {sub && <span className="mt-0.5 block truncate text-[12px] text-muted">{sub}</span>}
        </span>
        <span className="shrink-0 text-white/50">{trailing}</span>
      </ActionLink>
    </div>
  );
}
