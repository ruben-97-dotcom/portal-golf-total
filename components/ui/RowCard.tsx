import type { ComponentType, ReactNode } from "react";
import { ActionLink } from "./ActionLink";

/** Radkort: ikon i oransje til venstre, tittel (og undertekst), og et tegn til høyre (↗ eller ›). */
export function RowCard({
  href,
  external,
  icon: Icon,
  title,
  sub,
  trailing,
}: {
  href: string;
  external?: boolean;
  icon: ComponentType<{ size?: number }>;
  title: string;
  sub?: string;
  trailing: ReactNode;
}) {
  return (
    <ActionLink href={href} external={external} className="flex min-h-[64px] items-center gap-3.5 rounded-[20px] border border-line bg-surface px-4 py-3 transition active:scale-[0.99]">
      <span className="shrink-0 text-accent">
        <Icon size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] leading-tight font-bold text-ink">{title}</span>
        {sub && <span className="mt-0.5 block truncate text-[14px] text-ink-2">{sub}</span>}
      </span>
      <span className="shrink-0 text-ink-2">{trailing}</span>
    </ActionLink>
  );
}
