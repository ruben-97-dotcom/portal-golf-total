import type { ComponentType } from "react";
import { ActionLink } from "./ActionLink";
import { ClubPhoto } from "./ClubPhoto";

/**
 * Kort i Book-karusellen og på Book-siden: bilde (118 px høyt, 16 px radius), 8 px luft, navnet og en statuslinje.
 * Bredden settes av den som bruker kortet (karusellen: 2,5 kort per skjermbredde, maks 180 px).
 */
export function BookCard({
  href,
  external,
  image,
  icon,
  title,
  status,
  className = "",
  imageHeight = 118,
}: {
  href: string;
  external?: boolean;
  image: string | undefined;
  icon: ComponentType<{ size?: number }>;
  title: string;
  status: string;
  className?: string;
  imageHeight?: number;
}) {
  return (
    <ActionLink href={href} external={external} className={`block transition active:scale-[0.98] ${className}`}>
      <span className="block overflow-hidden rounded-[16px]" style={{ height: imageHeight }}>
        <ClubPhoto src={image} icon={icon} className="block h-full w-full" iconSize={28} />
      </span>
      <span className="mt-2 block truncate text-[15px] leading-tight font-bold text-ink">{title}</span>
      <span className="mt-0.5 block truncate text-[13px] text-muted">{status}</span>
    </ActionLink>
  );
}
