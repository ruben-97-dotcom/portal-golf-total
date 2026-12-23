import { IconCheck } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { handsOut, readyToPack, splitLines, type Place, type Station, type StoreAction, type StoreLine, type StoreOrder } from "@/lib/domain/storeScreen";
import type { EpochMs } from "@/lib/domain/types";
import { capitalize, formatDate, formatPrice, formatTime } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

/** En bestilling på skjermen. Trykk på en vare for å krysse den av, og på den grønne knappen når alt er klart. */
export function OrderTicket({ order: o, station, names, now, fresh, busy, onSeen, onAct }: { order: StoreOrder; station: Station; names: Record<Place, string>; now: EpochMs; fresh: boolean; busy: boolean; onSeen: () => void; onAct: (action: StoreAction, line?: string) => void }) {
  const t = useT();
  const s = t.store;
  const { mine, others } = splitLines(o, station);
  const minutes = o.orderedAt === null ? 0 : Math.max(0, Math.floor((now - o.orderedAt) / 60_000));
  const mineDone = mine.every((l) => l.done);
  const missing = others.filter((l) => !l.done);
  const out = handsOut(o, station);
  const packing = readyToPack(o, station);
  // Uten et fast sted (o.handOut er null) er det andre stedet ferdig uten å ha levert noe hit.
  const other = others[0] ? capitalize(names[others[0].station]) : "";
  const when = o.pickupAt === null ? (minutes < 1 ? s.justNow : fmt(s.minutes, { n: minutes })) : `${formatDate(new Date(o.pickupAt), now, t.common)} ${fmt(s.at, { time: formatTime(o.pickupAt) }).toLowerCase()}`;

  return (
    <article onClick={onSeen} className={`flex flex-col gap-3 rounded-[24px] border-2 p-4 ${fresh ? "border-warn bg-white/16" : o.ready ? "border-sg-signal bg-sg-green" : "border-transparent bg-white/10"}`}>
      <div className="flex items-start justify-between gap-3">
        <b className="text-[52px] leading-none font-bold tabular">{o.nr}</b>
        <span className="flex min-w-0 flex-col items-end gap-0.5 text-right">
          {fresh && <b className="rounded-full bg-warn px-3 py-1 text-[14px] leading-none text-on-white">{packing ? s.arrived : s.isNew}</b>}
          <b className="max-w-full truncate text-[18px] font-semibold">{o.name}</b>
          <span className="text-[15px] text-white/80">{s.occasion[o.occasion]}</span>
          <span className="text-[15px] font-semibold">{when}</span>
          {!o.ready && o.pickupAt === null && o.orderedAt !== null && o.prepMin > 0 && <b className="text-[15px] font-semibold">{fmt(s.promised, { time: formatTime(o.orderedAt + o.prepMin * 60_000) })}</b>}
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
          <span className="font-semibold">{!out ? fmt(s.theyMake, { who: other }) : missing.length ? fmt(s.stillMissing, { who: other }) : fmt(o.handOut ? s.delivered : s.andDone, { who: other })}</span>
          {(out && !missing.length ? others : out ? missing : others).map((l) => <span key={l.id}>{l.qty} × {l.name}</span>)}
        </div>
      )}
      {o.ready ? (
        <>
          <b className={`rounded-[14px] px-3 py-2.5 text-center text-[19px] ${o.paid ? "bg-white/12" : "bg-warn text-on-white"}`}>{o.paid ? s.paid : fmt(s.collect, { n: formatPrice(o.totalNok) })}</b>
          <PillButton size="lg" disabled={busy} onClick={() => onAct("hentet")} className="!text-[19px]">{s.handOut}</PillButton>
          <button type="button" disabled={busy} onClick={() => onAct("angre")} className="min-h-11 text-[15px] text-white/80 underline">{s.undo}</button>
        </>
      ) : mineDone && !packing && others.length > 0 ? (
        <>
          <span className="flex items-center justify-center gap-2 py-2 text-center text-[17px] font-semibold text-sg-signal-soft"><IconCheck size={18} strokeWidth={3} className="flex-none" />{out ? s.donePart : fmt(s.deliveredTo, { place: names[o.handOut!] })}</span>
          {out && o.handOut && <button type="button" disabled={busy} onClick={() => onAct("samlet")} className="min-h-11 text-[15px] text-white/80 underline">{s.haveAll}</button>}
        </>
      ) : (
        <PillButton variant="green" size="lg" disabled={busy} onClick={() => onAct("ferdig")} className="!text-[19px]">{!out ? fmt(s.deliver, { place: names[o.handOut!] }) : missing.length ? s.done : s.doneAll}</PillButton>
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
