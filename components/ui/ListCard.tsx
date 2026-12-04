import type { ComponentType, ReactNode } from "react";
import { ClubPhoto } from "./ClubPhoto";

/**
 * Listekort: bilde 60 × 60 (12 px radius) til venstre, tittel og undertekst i midten, en handling til høyre.
 * --ck-soft, 18 px radius, 12 px polstring (rangeballer på forsiden).
 */
export function ListCard({
  image,
  icon,
  title,
  sub,
  action,
}: {
  image: string | undefined;
  icon: ComponentType<{ size?: number }>;
  title: string;
  sub: ReactNode;
  action: ReactNode;
}) {
  return (
    <section className="flex items-center gap-3.5 rounded-[18px] bg-soft p-3">
      <ClubPhoto src={image} icon={icon} iconSize={26} className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[12px]" />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[17px] leading-tight font-bold text-ink">{title}</h2>
        <p className="mt-0.5 truncate text-[13px] text-muted">{sub}</p>
      </div>
      {action}
    </section>
  );
}
