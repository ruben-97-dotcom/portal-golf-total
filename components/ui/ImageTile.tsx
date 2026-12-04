import type { ComponentType } from "react";
import { ActionLink } from "./ActionLink";
import { ClubPhoto } from "./ClubPhoto";

/**
 * Bildeflis: klubbens bilde over hele flisen (22 px radius), mørk overgang nederst, navnet og en statuslinje
 * nede til venstre. Uten bilde: kortflate med kant og modulens ikon i oransje.
 */
export function ImageTile({
  href,
  external,
  image,
  icon,
  title,
  status,
  height = 150,
}: {
  href: string;
  external?: boolean;
  image: string | undefined;
  icon: ComponentType<{ size?: number }>;
  title: string;
  status: string;
  height?: number;
}) {
  return (
    <ActionLink
      href={href}
      external={external}
      className="relative block overflow-hidden rounded-[22px] border border-line bg-surface transition active:scale-[0.98]"
    >
      <span className="block" style={{ height }}>
        <ClubPhoto src={image} icon={icon} iconSize={30} className="absolute inset-0 h-full w-full" iconClassName="-mt-8" />
      </span>
      {image && <span aria-hidden className="absolute inset-0" style={{ background: "var(--ck-tile-scrim)" }} />}
      <span className={`absolute inset-x-0 bottom-0 px-4 pb-3.5 ${image ? "photo-text text-white" : "text-ink"}`}>
        <span className="block truncate text-[18px] leading-tight font-bold tight">{title}</span>
        <span className={`mt-0.5 block truncate text-[13px] ${image ? "text-tile-text" : "text-ink-2"}`}>{status}</span>
      </span>
    </ActionLink>
  );
}
