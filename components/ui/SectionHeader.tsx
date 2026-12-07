import Link from "next/link";
import type { ReactNode } from "react";
import { IconArrowRight } from "./icons";

/** Seksjonstittel (17–19 px/600) med en lenke eller en liten tekst til høyre («Se alt →», «Desember»). */
export function SectionHeader({
  title,
  id,
  size = 18,
  href,
  linkLabel,
  arrow = false,
  aside,
  className = "",
}: {
  title: string;
  id?: string;
  size?: 17 | 18 | 19;
  href?: string;
  linkLabel?: string;
  arrow?: boolean;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-between gap-3 ${className}`}>
      <h2 id={id} className="m-0 font-semibold" style={{ fontSize: size }}>
        {title}
      </h2>
      {href && linkLabel ? (
        <Link href={href} className="-my-3 inline-flex min-h-11 items-center gap-1 text-[14px] font-medium text-white/85">
          {linkLabel}
          {arrow && <IconArrowRight size={16} />}
        </Link>
      ) : (
        aside && <span className="text-[13px] text-muted">{aside}</span>
      )}
    </div>
  );
}
