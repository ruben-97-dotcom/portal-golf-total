import { IconCheck } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { splitLines, type Station, type StoreAction, type StoreLine, type StoreOrder } from "@/lib/domain/storeScreen";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

/** En bestilling på skjermen. Trykk på en vare for å krysse den av, og på den grønne knappen når alt er klart. */
export function OrderTicket({ order: o, station, now, fresh, busy, onSeen, onAct }: { order: StoreOrder; station: Station; now: EpochMs; fresh: boolean; busy: boolean; onSeen: () => void; onAct: (action: StoreAction, line?: string) => void }) {
  const t = useT();
  const s = t.store;
  const { mine, others } = splitLines(o, station);
  const minutes = o.orderedAt === null ? 0 : Math.max(0, Math.floor((now - o.orderedAt) / 60_000));
  const othersDone = others.every((l) => l.picked);
  const partDone = !o.ready && !othersDone && mine.every((l) => l.picked);
  const when = o.pickupAt === null ? (minutes < 1 ? s.justNow : fmt(s.minutes, { n: minutes })) : `${formatDate(new Date(o.pickupAt), now, t.common)} ${fmt(s.at, { time: formatTime(o.pickupAt) }).toLowerCase()}`;

  return (
    <article onClick={onSeen} className={`flex flex-col gap-3 rounded-[24px] border-2 p-4 ${fresh ? "border-warn bg-white/16" : o.ready ? "border-sg-signal bg-sg-green" : "border-transparent bg-white/10"}`}>
      <div className="flex items-start justify-between gap-3">
        <b className="text-[52px] leading-none font-bold tabular">{o.nr}</b>
        <span className="flex min-w-0 flex-col items-end gap-0.5 text-right">
          {fresh && <b className="rounded-full bg-warn px-3 py-1 text-[14px] leading-none text-on-white">{s.isNew}</b>}
          <b className="max-w-full truncate text-[18px] font-semibold">{o.name}</b>
          <span className="text-[15px] text-white/80">{s.occasion[o.occasion]}</span>
          <span className="text-[15px] font-semibold">{when}</span>
        </span>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {mine.map((l) => (
          <li key={l.id}>
            <button
              type="button"
              aria-pressed={l.picked}
              aria-label={fmt(s.pick, { name: l.name })}
              disabled={busy || o.ready}
              onClick={() => onAct(l.picked ? "angre_plukk" : "plukk", l.id)}
              className={`flex min-h-[52px] w-full items-center gap-3 rounded-[14px] px-3 text-left text-[20px] ${l.picked ? "bg-white/6 text-white/75" : "bg-white/12 font-semibold"}`}
            >
              <span className={`grid h-7 w-7 flex-none place-items-center rounded-full ${l.picked ? "bg-sg-signal text-sg-green-deep" : "border-2 border-white/45"}`}>{l.picked && <IconCheck size={16} strokeWidth={3} />}</span>
              <LineText line={l} />
            </button>
          </li>
        ))}
      </ul>
      {others.length > 0 && !o.ready && (
        <div className="flex flex-col gap-0.5 border-t border-divider pt-2 text-[16px] text-white/80">
          <span className="font-semibold">{fmt(othersDone ? s.andDone : s.stillMissing, { who: s.who[others[0]!.station] })}</span>
          {!othersDone && others.filter((l) => !l.picked).map((l) => <span key={l.id}>{l.qty} × {l.name}</span>)}
        </div>
      )}
      {o.ready ? (
        <>
          <b className={`rounded-[14px] px-3 py-2.5 text-center text-[19px] ${o.paid ? "bg-white/12" : "bg-warn text-on-white"}`}>{o.paid ? s.paid : fmt(s.collect, { n: formatPrice(o.totalNok) })}</b>
          <PillButton size="lg" disabled={busy} onClick={() => onAct("hentet")} className="!text-[19px]">{s.handOut}</PillButton>
          <button type="button" disabled={busy} onClick={() => onAct("angre")} className="min-h-11 text-[15px] text-white/80 underline">{s.undo}</button>
        </>
      ) : partDone ? (
        <span className="flex items-center justify-center gap-2 py-2 text-[17px] font-semibold text-sg-signal-soft"><IconCheck size={18} strokeWidth={3} />{s.donePart}</span>
      ) : (
        <PillButton variant="green" size="lg" disabled={busy} onClick={() => onAct("ferdig")} className="!text-[19px]">{othersDone ? s.doneAll : s.done}</PillButton>
      )}
    </article>
  );
}

function LineText({ line: l }: { line: StoreLine }) {
  return (
    <span className="flex min-w-0 flex-col py-1.5 leading-tight">
      <span className={l.picked ? "line-through" : ""}>{l.qty > 1 && <b className="text-warn">{l.qty} × </b>}{l.name}</span>
      {l.menu && <span className="text-[14px] font-normal text-white/75">{l.menu}</span>}
    </span>
  );
}
