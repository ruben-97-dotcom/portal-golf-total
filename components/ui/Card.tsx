import type { ReactNode } from "react";

/** Kortet i Clubkey: mørk flate (#141416) med tynn kant og 24 px radius. Alle kort i appen er dette. */
export function Card({ children, className = "", as: Tag = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" } & Record<`aria-${string}`, string>) {
  return (
    <Tag className={`rounded-[24px] border border-line bg-surface ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
