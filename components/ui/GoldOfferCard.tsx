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
  text,
  perks,
  note,
  price,
  was,
  wasLabel,
  action,
  card,
  className = "",
}: {
  kicker: string;
  title: ReactNode;
  text?: string;
  perks: string[];
  /** Vilkårene, én linje hver, med liten skrift over prisen. */
  note?: string[];
  price: string;
  was?: string;
  /** Hva `was` er, for skjermlesere. */
  wasLabel?: string;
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
      {text && <p className="m-0 text-[14px]">{text}</p>}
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
      {note && <p className="m-0 text-[12px] leading-snug opacity-80">{note.map((n) => <span key={n} className="block">{n}</span>)}</p>}
      <div className="mt-auto flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 whitespace-nowrap">
          <b className="text-[24px] text-gold-text">{price}</b>
          {was && (
            <span className="text-[13px]">
              {wasLabel && <span className="sr-only">{wasLabel} </span>}
              <s className="opacity-55">{was}</s>
            </span>
          )}
        </span>
        {action}
      </div>
    </article>
  );
}
