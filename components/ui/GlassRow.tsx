import type { ComponentType, ReactNode } from "react";
import { ActionLink } from "./ActionLink";
import { IconChevronRight } from "./icons";

/**
 * Rad i en glassliste (Meg: «Spillet mitt», «Konto», «Klubben»): ikonflis 34 px, tittel og undertekst, en verdi
 * til høyre og ›. Minst 54 px høy. Uten `href` og `onClick` er raden bare tekst. Linje mellom radene.
 */
export function GlassRow({
  icon: Icon,
  title,
  sub,
  value,
  href,
  external,
  onClick,
  chevron = true,
  last = false,
  expanded,
}: {
  icon: ComponentType<{ size?: number; strokeWidth?: number }>;
  title: string;
  sub?: string;
  value?: ReactNode;
  href?: string;
  external?: boolean;
  onClick?: () => void;
  chevron?: boolean;
  last?: boolean;
  expanded?: boolean;
}) {
  const inner = (
    <>
      <span className="grid h-[34px] w-[34px] flex-none place-items-center rounded-[10px] bg-glass-soft">
        <Icon size={18} strokeWidth={1.9} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col text-left">
        <span className="truncate text-[15px] font-semibold">{title}</span>
        {sub && <span className="truncate text-[12px] text-muted">{sub}</span>}
      </span>
      {value !== undefined && <span className="flex-none text-[13px] text-muted">{value}</span>}
      {chevron && <IconChevronRight size={16} strokeWidth={2} className="flex-none text-white/50" />}
    </>
  );
  const cls = `flex min-h-[54px] w-full items-center gap-3 ${last ? "" : "border-b border-divider"}`;
  if (href) {
    return (
      <ActionLink href={href} external={external} className={cls}>
        {inner}
      </ActionLink>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-expanded={expanded} className={cls}>
        {inner}
      </button>
    );
  }
  return <div className={cls}>{inner}</div>;
}
