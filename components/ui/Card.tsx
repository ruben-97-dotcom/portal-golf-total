import type { ReactNode } from "react";

/** Kortet i Clubkey: --ck-soft, 18 px radius, ingen kant og ingen skygge. Alle kort i appen er dette. */
export function Card({ children, className = "", as: Tag = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" | "article" } & Record<`aria-${string}`, string>) {
  return (
    <Tag className={`rounded-[18px] bg-soft ${className}`} {...rest}>
      {children}
    </Tag>
  );
}
