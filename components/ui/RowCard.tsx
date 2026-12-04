import type { ComponentType, ReactNode } from "react";
import { ActionLink } from "./ActionLink";
import { ClubPhoto } from "./ClubPhoto";

/** Rad-kort: lite bilde (64 × 52) til venstre, tittel og undertekst, og et tegn til høyre (↗ eller ›). */
export function RowCard({
  href,
  external,
  image,
  icon,
  title,
  sub,
  trailing,
}: {
  href: string;
  external?: boolean;
  image: string | undefined;
  icon: ComponentType<{ size?: number }>;
  title: string;
  sub: string;
  trailing: ReactNode;
}) {
  return (
    <ActionLink href={href} external={external} className="flex min-h-[76px] items-center gap-4 rounded-[22px] bg-surface p-3 pr-5 shadow-card transition active:scale-[0.99]">
      <ClubPhoto src={image} icon={icon} iconSize={22} className="h-[52px] w-16 shrink-0 overflow-hidden rounded-[14px]" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] leading-tight font-extrabold tight text-ink">{title}</span>
        <span className="mt-0.5 block truncate text-[14px] text-ink-2">{sub}</span>
      </span>
      <span className="shrink-0 text-ink-2">{trailing}</span>
    </ActionLink>
  );
}
