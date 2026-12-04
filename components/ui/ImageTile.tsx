import type { ComponentType } from "react";
import { ActionLink } from "./ActionLink";
import { ClubPhoto } from "./ClubPhoto";

/** Bildeflis på forsiden: bilde øverst (112 px), navn og en statuslinje under. */
export function ImageTile({
  href,
  external,
  image,
  icon,
  title,
  status,
}: {
  href: string;
  external?: boolean;
  image: string | undefined;
  icon: ComponentType<{ size?: number }>;
  title: string;
  status: string;
}) {
  return (
    <ActionLink href={href} external={external} className="block overflow-hidden rounded-[24px] bg-surface shadow-card transition active:scale-[0.98]">
      <ClubPhoto src={image} icon={icon} className="block h-[112px] w-full" />
      <span className="block px-4 pt-3 pb-4">
        <span className="block truncate text-[17px] leading-tight font-extrabold tight text-ink">{title}</span>
        <span className="mt-1 block truncate text-[14px] text-ink-2">{status}</span>
      </span>
    </ActionLink>
  );
}
