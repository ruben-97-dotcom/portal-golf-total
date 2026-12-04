import type { ReactNode } from "react";

/** Hvitt kort med Clubkey-skyggen. Alle kort i appen er dette. */
export function Card({ children, className = "", as: Tag = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" } & Record<`aria-${string}`, string>) {
  return (
    <Tag className={`rounded-[24px] bg-surface shadow-card ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
