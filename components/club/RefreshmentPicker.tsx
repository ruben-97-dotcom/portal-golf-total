"use client";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconMinus, IconPlus } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { assetUrl } from "@/lib/assetUrl";
import { basketCount, basketTotal, changeQty, type Basket } from "@/lib/domain/basket";
import { formatKr } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

export interface Refreshment {
  id: string;
  name: string;
  sub: string;
  priceNok: number;
  image: string;
}

/**
 * «Mat og drikke til runden?»: varer i en karusell. Ett trykk på «Legg til» legger varen i kurven, og så blir knappen
 * til − antall +. Varene står klare i golfbilen og betales sammen med bookingen.
 */
export function RefreshmentPicker({ items, basket, onChange, intro }: { items: readonly Refreshment[]; basket: Basket; onChange: (b: Basket) => void; intro?: string }) {
  const e = useT().golfbil.extras;
  const count = basketCount(basket);
  return (
    <section className="flex flex-col gap-2">
      <SectionHeader title={e.title} size={18} aside={e.aside} className="mt-1" />
      <p className="m-0 -mt-1 text-[13px] leading-snug text-white/80">{intro ?? e.intro}</p>
      <ul className="no-scrollbar -mr-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto pr-4 pb-1">
        {items.map((it) => {
          const qty = basket[it.id] ?? 0;
          return (
            <li key={it.id} className="w-[146px] shrink-0 snap-start">
              <GlassCard className={`flex h-full flex-col gap-2 rounded-[20px] p-2 ${qty ? "ring-2 ring-sg-signal" : ""}`}>
                <div className="relative aspect-square overflow-hidden rounded-[14px] bg-white">
                  <img src={assetUrl(it.image)} alt="" loading="lazy" className="h-full w-full object-contain" />
                  {qty > 0 && (
                    <span className="absolute top-1.5 right-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-sg-signal px-1.5 text-[12px] font-bold text-sg-green-deep tabular">
                      {qty}
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col px-1">
                  <b className="text-[14px] leading-tight font-semibold">{it.name}</b>
                  <span className="text-[11px] text-white/75">{it.sub}</span>
                  <b className="mt-1 text-[15px] font-bold tabular">{formatKr(it.priceNok)}</b>
                </div>
                {qty === 0 ? (
                  <button
                    type="button"
                    onClick={() => onChange(changeQty(basket, it.id, 1))}
                    aria-label={fmt(e.addAria, { name: it.name })}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-white text-[14px] font-semibold text-on-white active:scale-[0.97]"
                  >
                    <IconPlus size={16} />
                    {e.add}
                  </button>
                ) : (
                  <div className="flex min-h-11 items-center justify-between rounded-full bg-sg-signal text-sg-green-deep">
                    <button type="button" onClick={() => onChange(changeQty(basket, it.id, -1))} aria-label={fmt(e.less, { name: it.name })} className="grid h-11 w-11 place-items-center">
                      <IconMinus size={18} />
                    </button>
                    <b className="text-[16px] tabular" aria-live="polite">{qty}</b>
                    <button type="button" onClick={() => onChange(changeQty(basket, it.id, 1))} aria-label={fmt(e.more, { name: it.name })} className="grid h-11 w-11 place-items-center">
                      <IconPlus size={18} />
                    </button>
                  </div>
                )}
              </GlassCard>
            </li>
          );
        })}
      </ul>
      {count > 0 && <p className="m-0 text-[13px] font-semibold text-sg-signal-soft">{fmt(e.added, { n: count, sum: formatKr(basketTotal(basket, items)) })}</p>}
    </section>
  );
}
