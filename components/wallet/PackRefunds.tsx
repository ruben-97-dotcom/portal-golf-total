"use client";
import Link from "next/link";
import { useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillButton } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { BookingRejected } from "@/lib/domain/portal";
import { packsOf, type Pack, type RefundQuote, type Wallet, type WalletRefund } from "@/lib/domain/wallet";
import { minutesText } from "@/lib/duration";
import { formatIsoDay, formatLongDate, formatPrice } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { bucketsText } from "./WalletCard";

/** Penger tilbake for det som ikke er brukt av en pakke. Serveren regner ut beløpet, og klubben svarer i portalen. */

/** Én ting om gangen, og feilen i klartekst. */
function useAction() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error: error && <p role="alert" className="m-0 text-[13px]">{error}</p>, run };
}

/** Der pengene er nå. */
export function Refunds({ refunds }: { refunds: readonly WalletRefund[] }) {
  return refunds.map((r, i) => <Status key={`${r.packId}-${i}`} of={r} />);
}

function Status({ of: r }: { of: WalletRefund }) {
  const slug = useClub().syntriq!.slug;
  const t = useT();
  const s = t.live.lommebok.refund;
  const { busy, error, run } = useAction();
  return (
    <GlassCard as="section" className="flex flex-col items-start gap-1 p-4">
      <b className="text-[17px] font-semibold">{r.name}</b>
      <p className="m-0 text-[14px]">{fmt(s.state[r.state], { amount: formatPrice(r.amountNok) })}</p>
      {r.message && <p className="m-0 text-[14px] text-muted">{fmt(s.message, { text: r.message })}</p>}
      {r.state === "asked" && <PillButton variant="glass" className="mt-2" disabled={busy} onClick={() => run(() => getServices().wallet.withdrawRefund(slug, r.packId))}>{busy ? t.live.sending : s.keep}</PillButton>}
      {error}
    </GlassCard>
  );
}

export function BoughtPacks({ wallet }: { wallet: Wallet }) {
  const club = useClub();
  const s = useT().live.lommebok;
  const packs = packsOf(wallet);
  if (packs.length === 0) return null;
  return (
    <>
      <SectionHeader title={s.packs} className="mt-2" />
      <GlassCard as="ul" className="m-0 flex list-none flex-col px-4 py-1">
        {packs.map((p) => <PackRow key={p.id} pack={p} />)}
      </GlassCard>
      <Link href={`/${club.slug}/butikk/angrerett`} className="self-start px-1 py-2 text-[13px] text-muted underline underline-offset-4">{s.refund.more}</Link>
    </>
  );
}

function PackRow({ pack: p }: { pack: Pack }) {
  const slug = useClub().syntriq!.slug;
  const t = useT();
  const s = t.live.lommebok;
  const [quote, setQuote] = useState<RefundQuote | null>(null);
  const { busy, error, run } = useAction();
  const see = () => run(async () => setQuote(await getServices().wallet.refundQuote(slug, p.id)));
  // Er noe brukt i mellomtiden, stemmer ikke beløpet lenger, og man må se det på nytt.
  const ask = (q: RefundQuote) => run(() => getServices().wallet.askRefund(slug, p.id, q.amountNok).catch((e: unknown) => {
    setQuote(null);
    throw e;
  }));
  return (
    <li className="flex flex-col gap-2 border-b border-divider py-3 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <b className="text-[15px] font-semibold">{p.name}</b>
          <span className="text-[13px] text-muted">{fmt(s.until, { date: formatLongDate(p.expiresAt - 1) })}</span>
          {p.regretUntil && <span className="text-[13px] text-muted">{fmt(s.refund.until, { date: formatIsoDay(p.regretUntil) })}</span>}
        </span>
        {!quote && p.regretUntil && <button type="button" disabled={busy} aria-label={fmt(s.refund.askName, { name: p.name })} onClick={see} className="min-h-11 flex-none text-[14px] font-semibold underline underline-offset-4 disabled:opacity-60">{busy ? t.live.sending : s.refund.ask}</button>}
      </div>
      {quote && <Quote of={quote} busy={busy} onAsk={() => ask(quote)} onKeep={() => setQuote(null)} />}
      {error}
    </li>
  );
}

function Quote({ of: q, busy, onAsk, onKeep }: { of: RefundQuote; busy: boolean; onAsk: () => void; onKeep: () => void }) {
  const t = useT();
  const { kinds, refund: s } = t.live.lommebok;
  const amount = formatPrice(q.amountNok);
  return (
    <div role="status" className="flex flex-col gap-3 pb-1">
      <div>
        <b className="block text-[20px] leading-tight font-bold">{fmt(s.title, { amount })}</b>
        <span className="text-[13px] text-muted">{fmt(s.ofPrice, { price: formatPrice(q.priceNok) })}{q.amountNok < q.priceNok && ` ${s.how}`}</span>
      </div>
      <dl className="m-0 flex flex-col text-[14px]">
        <dt className="text-[13px] text-muted">{s.unused}</dt>
        {q.parts.map((x) => {
          const text = (n: number) => (x.kind === "balls" ? bucketsText(n, t) : n > 0 ? minutesText(n, t) : "0");
          return <dd key={x.kind} className="m-0 flex justify-between gap-3 py-0.5"><span>{kinds[x.kind]}</span><span className="tabular">{x.left === x.total ? text(x.left) : x.kind === "balls" ? fmt(t.live.lommebok.leftOf, { left: x.left, total: x.total }) : fmt(t.live.lommebok.left, { left: text(x.left), total: text(x.total) })}</span></dd>;
        })}
      </dl>
      <p className="m-0 text-[14px]">{q.instant ? s.instant : `${s.club} ${s.locked}`}</p>
      <div className="flex flex-wrap gap-2">
        <PillButton disabled={busy} onClick={onAsk}>{busy ? t.live.sending : fmt(q.instant ? s.sendInstant : s.send, { amount })}</PillButton>
        <PillButton variant="glass" disabled={busy} onClick={onKeep}>{s.keep}</PillButton>
      </div>
    </div>
  );
}
