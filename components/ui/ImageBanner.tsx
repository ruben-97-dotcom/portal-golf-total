import type { ComponentType } from "react";
import { IconArrowRight } from "./icons";
import { ActionLink } from "./ActionLink";
import { ClubPhoto } from "./ClubPhoto";

/** Bildebanner (160 px): mørk overgang fra venstre, hvit tekst og en rund messingknapp med pil. */
export function ImageBanner({ href, image, icon, title, sub, label }: { href: string; image: string | undefined; icon: ComponentType<{ size?: number }>; title: string; sub: string; label: string }) {
  return (
    <ActionLink href={href} label={label} className="relative block h-[160px] overflow-hidden rounded-[24px] text-white shadow-card transition active:scale-[0.99]">
      <ClubPhoto src={image} icon={icon} iconSize={72} iconClassName="translate-x-[30%] opacity-25" className="absolute inset-0 h-full w-full" />
      <span aria-hidden className="absolute inset-0" style={{ background: "var(--ck-banner-scrim)" }} />
      <span className="relative flex h-full flex-col justify-end p-5 pr-24">
        <span className="block text-[22px] leading-tight font-extrabold tight">{title}</span>
        <span className="mt-1 block text-[15px] leading-snug text-on-navy-muted">{sub}</span>
      </span>
      <span aria-hidden className="absolute right-4 bottom-4 grid h-12 w-12 place-items-center rounded-full bg-brass text-navy-deep">
        <IconArrowRight size={22} />
      </span>
    </ActionLink>
  );
}
