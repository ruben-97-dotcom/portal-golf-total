"use client";
import { useId, useState } from "react";
import { IconStar } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { BookingRejected } from "@/lib/domain/portal";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";

/** Det kunden har fylt ut, og avslutningen: sender stjernene (om de er valgt) og lukker boblen for godt. */
export function useOrderFeedback(slug: string, bookingId: string) {
  const t = useT();
  const [stars, setStars] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function finish() {
    setBusy(true);
    setError(null);
    try {
      await getServices().portal.orderFeedback(slug, bookingId, stars, comment);
      return true;
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { stars, setStars, comment, setComment, busy, error, setError, finish };
}

/** Én til fem stjerner og en kommentar. `label` er knappen når ingenting er fylt ut. */
export function OrderFeedbackForm({ of: f, label, onDone }: { of: ReturnType<typeof useOrderFeedback>; label: string; onDone: () => void }) {
  const s = useT().live.butikk.feedback;
  const id = useId();
  const submit = async () => {
    if (f.stars === null && f.comment.trim()) return f.setError(s.needStars);
    if (await f.finish()) onDone();
  };
  return (
    <div className="flex flex-col gap-3">
      <fieldset className="m-0 flex min-w-0 flex-col items-center gap-1 border-0 p-0">
        <legend className="mx-auto mb-1 text-[15px] font-semibold">{s.title}</legend>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={`grid h-12 w-12 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-focus-visible:outline-white ${f.stars !== null && n <= f.stars ? "text-sg-signal" : "text-faint"}`}>
              <input type="radio" name={id} className="sr-only" checked={f.stars === n} onChange={() => (f.setStars(n), f.setError(null))} />
              <span className="sr-only">{fmt(s.star, { n })}</span>
              <IconStar size={34} strokeWidth={1.6} fill={f.stars !== null && n <= f.stars ? "currentColor" : "none"} />
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-left text-[13px] text-muted">
        {s.comment}
        <textarea
          rows={2}
          maxLength={500}
          value={f.comment}
          placeholder={s.placeholder}
          onChange={(e) => (f.setComment(e.target.value), f.setError(null))}
          className="w-full resize-none rounded-[14px] border border-white/16 bg-white/10 px-3.5 py-2.5 text-[16px] text-white outline-none placeholder:text-faint focus:border-sg-signal"
        />
      </label>
      <p className="m-0 text-[12px] text-muted">{s.note}</p>
      {f.error && <p role="alert" className="m-0 text-[13px]">{f.error}</p>}
      <PillButton variant={f.stars === null ? "white" : "green"} size="lg" disabled={f.busy} onClick={submit}>{label}</PillButton>
    </div>
  );
}
