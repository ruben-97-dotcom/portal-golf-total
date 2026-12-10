import type { HTMLAttributes } from "react";

/** Frostet glasskort over bildet: 22 px radius (store kort 24–28 px via className). */
export function GlassCard({ className = "", as: Tag = "div", ...props }: HTMLAttributes<HTMLElement> & { as?: "div" | "section" | "article" | "li" | "ul" }) {
  return <Tag {...props} className={`glass rounded-[22px] ${className}`} />;
}
