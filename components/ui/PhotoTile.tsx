import type { ComponentType } from "react";
import { ActionLink } from "./ActionLink";
import { ClubPhoto } from "./ClubPhoto";

/**
 * Bildeflis (forsiden og Butikk): bildet fyller flisen, mørk overgang nederst, navn og status nederst til venstre,
 * og eventuelt en hvit pille øverst til høyre («Kjøp», «Book»). Hele flisen er trykkflaten.
 */
export function PhotoTile({
  href,
  image,
  icon,
  title,
  sub,
  action,
  height = 112,
  position,
  onClick,
  subSize = 12,
}: {
  href: string;
  image: string | undefined;
  icon: ComponentType<{ size?: number }>;
  title: string;
  sub: string;
  action?: string;
  height?: number;
  position?: string;
  onClick?: () => void;
  subSize?: 11 | 12;
}) {
  const body = (
    <>
      <ClubPhoto src={image} icon={icon} className="absolute inset-0 h-full w-full" position={position} />
      <span aria-hidden className="absolute inset-0" style={{ background: "var(--ck-tile-overlay)" }} />
      {action && (
        <span className="absolute top-2.5 right-2.5 inline-flex min-h-[34px] items-center rounded-full bg-white px-3.5 text-[13px] font-bold text-on-white">{action}</span>
      )}
      <span className="photo-text absolute right-3 bottom-2.5 left-3 flex flex-col">
        <b className="truncate text-[16px] leading-tight font-semibold">{title}</b>
        <span className="truncate opacity-85" style={{ fontSize: subSize }}>{sub}</span>
      </span>
    </>
  );
  const cls = "relative block overflow-hidden rounded-[22px] border border-white/22 text-left transition active:scale-[0.98]";
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${cls} w-full`} style={{ height }}>
        {body}
      </button>
    );
  }
  return (
    <ActionLink href={href} className={cls} label={`${title}, ${sub}`}>
      <span className="block" style={{ height }}>{body}</span>
    </ActionLink>
  );
}
