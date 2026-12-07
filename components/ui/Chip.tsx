import type { ReactNode } from "react";

/** Liten pille med merkelapp: «TRACKMAN», «INNE», «−20 %». */
export type ChipTone = "green" | "glass" | "gold" | "signal";
const TONE: Record<ChipTone, string> = {
  green: "bg-sg-signal text-sg-green-deep",
  glass: "bg-white/18 text-white",
  gold: "bg-gold-text text-gold-ink",
  signal: "bg-sg-signal-tint text-sg-signal-soft",
};

export function Chip({ tone = "glass", children, className = "" }: { tone?: ChipTone; children: ReactNode; className?: string }) {
  return <span className={`inline-flex flex-none items-center rounded-full px-[9px] py-1 text-[11px] leading-none font-bold uppercase ${TONE[tone]} ${className}`}>{children}</span>;
}
