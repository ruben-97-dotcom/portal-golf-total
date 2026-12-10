import type { ReactNode } from "react";
import { IconCheck } from "./icons";

/**
 * Salg av pakker og klippekort – det ENESTE stedet gull brukes. Mørkt gullkort, et gyllent kort som stikker opp
 * over kanten til høyre (`card`), en liten overskrift, tittel, tre fordeler med gullhake, pris med førpris, og
 * gullknappen. Gi kortet `margin-top` (30–44 px) så det gylne kortet får plass.
 */
export function GoldOfferCard({
  kicker,
  title,
  perks,
  price,
  was,
  action,
  card,
  className = "",
}: {
  kicker: string;
  title: ReactNode;
  perks: string[];
  price: string;
  was?: string;
  action: ReactNode;
  card: ReactNode;
  className?: string;
}) {
  return (
    <article className={`bg-gold-card relative flex flex-col gap-3 rounded-[26px] border border-gold-border px-4 pt-[18px] pb-4 ${className}`}>
      <div aria-hidden className="absolute -top-11 right-2.5">
        {card}
      </div>
      <span className="self-start rounded-full bg-gold-tint px-3 py-1 text-[13px] font-extrabold tracking-[0.08em] text-gold-text uppercase">{kicker}</span>
      <h3 className="m-0 max-w-[185px] text-[24px] leading-[1.1] font-extrabold tracking-[-0.02em] whitespace-pre-line">{title}</h3>
      <ul className="flex flex-col gap-2">
        {perks.map((p) => (
          <li key={p} className="flex items-center gap-2 text-[14px]">
            <span className="grid h-[22px] w-[22px] flex-none place-items-center rounded-full bg-gold-tint text-gold-text">
              <IconCheck size={13} strokeWidth={2.8} />
            </span>
            {p}
          </li>
        ))}
      </ul>
      <div className="mt-0.5 flex items-center justify-between gap-3">
        <span className="inline-flex items-baseline gap-2">
          <b className="text-[24px] text-gold-text">{price}</b>
          {was && <s className="text-[13px] opacity-55">{was}</s>}
        </span>
        {action}
      </div>
    </article>
  );
}
