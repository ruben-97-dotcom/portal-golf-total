"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconChevronDown, IconDriver } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { Sheet } from "@/components/ui/Sheet";
import { FIELDS, fromMs, isFull, readDraft, SPEED_UNITS, TRACKMAN_CLUBS, type Bag, type ClubNumbers, type Draft, type NumberField, type SpeedUnit } from "@/lib/domain/trackman";
import { useAccount } from "@/lib/hooks/useServices";
import { readSpeedUnit, readTrackman, useTrackman, writeSpeedUnit, writeTrackman } from "@/lib/hooks/useTrackman";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { LivePage, Note } from "./parts";

/** Inngangen på Meg. Bare for klubber der SafeGolf-appen er koblet til, for det er der tallene brukes. */
export function TrackmanRow() {
  const club = useClub();
  const s = useT().live.trackman;
  const data = useTrackman();
  if (!club.syntriq?.safegolfApp) return null;
  const n = Object.keys(data?.bag ?? {}).length;
  return (
    <GlassCard className="px-3.5">
      <GlassRow href={`/${club.slug}/meg/trackman`} icon={IconDriver} title={s.row} sub={n === 0 ? s.rowNone : n === 1 ? s.rowOne : fmt(s.rowMany, { n })} last />
    </GlassCard>
  );
}

/** Lagrer på telefonen, og i kontoen når man er logget inn. Et nytt valg er alltid nyere enn det forrige, også med feil klokke. */
function save(bag: Bag) {
  writeTrackman({ bag, at: Math.max(getServices().clock.now(), (readTrackman()?.at ?? 0) + 1) });
  void getServices().account.sync();
}

/** Meg → TrackMan: tallene per kølle. Brukes i slagsimuleringen og «kan du slå» i SafeGolf. */
export function TrackmanPage() {
  const club = useClub();
  const s = useT().live.trackman;
  const back = useSearchParams().get("fra") === "spill" && club.course3d ? "info/spill" : "meg";
  return (
    <LivePage title={s.title} lead={s.lead} back={`/${club.slug}/${back}`} bottom="nav">
      <Numbers />
    </LivePage>
  );
}

/**
 * De samme tallene i et ark over banen i SafeGolf, i SafeGolf sitt lyse uttrykk. Man blir på hullet, og SafeGolf får de nye tallene med en gang.
 * Laget kjenner kontoen (tallene lagres der), og skal derfor ALDRI kjenne delingen (lib/domain/anonymousPosition.ts).
 */
export function SafeGolfNumbers({ onClose }: { onClose: () => void }) {
  const s = useT().live.trackman;
  return (
    <Sheet title={s.sheet} lead={s.lead} page="numbers" onClose={onClose} className="sg-paper font-sora">
      <Numbers />
    </Sheet>
  );
}

function Numbers() {
  const s = useT().live.trackman;
  const data = useTrackman();
  const account = useAccount();
  const [open, setOpen] = useState<string | null>(null);
  const [unit, setUnit] = useState<SpeedUnit>("mph");
  useEffect(() => {
    setUnit(readSpeedUnit());
    void getServices().account.sync();
  }, []);
  const bag = data?.bag ?? {};
  const change = (id: string, numbers: ClubNumbers | null) => {
    const { [id]: _old, ...rest } = readTrackman()?.bag ?? {};
    save(numbers ? { ...rest, [id]: numbers } : rest);
    setOpen(null);
  };
  return (
    <>
      <Note>{s.use}</Note>
      {Object.keys(bag).length > 0 && !bag.D && <Note>{s.driver}</Note>}
      <GlassCard className="px-3.5">
        {TRACKMAN_CLUBS.map((id) => {
          const n = bag[id];
          const on = open === id;
          return (
            <div key={id} className="border-b border-white/10 last:border-0">
              <button type="button" aria-expanded={on} disabled={data === undefined} onClick={() => setOpen(on ? null : id)} className="flex min-h-14 w-full items-center gap-3 text-left">
                <span className="flex-1 text-[16px] font-semibold">{s.clubs[id]}</span>
                {n ? (
                  <span className="text-right">
                    <b className="tabular block text-[16px]">{fmt(s.meters, { n: Math.round(n.carry) })}</b>
                    <span className="text-[12px] text-muted">{isFull(n) ? s.full : s.onlyLength}</span>
                  </span>
                ) : (
                  <span className="text-[14px] text-muted">{s.add}</span>
                )}
                <IconChevronDown size={18} className={`flex-none text-muted transition ${on ? "rotate-180" : ""}`} />
              </button>
              {on && (
                <NumbersForm
                  value={n}
                  unit={unit}
                  onUnit={(u) => (writeSpeedUnit(u), setUnit(u))}
                  onSave={(v) => change(id, v)}
                  onRemove={() => change(id, null)}
                  onCancel={() => setOpen(null)}
                />
              )}
            </div>
          );
        })}
      </GlassCard>
      <Note>
        {s.privacy} {account ? s.onAccount : s.onPhone}
      </Note>
    </>
  );
}

const show = (n: number | undefined) => (n === undefined ? "" : String(n).replace(".", ","));

function NumbersForm({ value, unit, onUnit, onSave, onRemove, onCancel }: { value?: ClubNumbers; unit: SpeedUnit; onUnit: (u: SpeedUnit) => void; onSave: (n: ClubNumbers) => void; onRemove: () => void; onCancel: () => void }) {
  const s = useT().live.trackman;
  const [draft, setDraft] = useState<Draft>(() => Object.fromEntries(FIELDS.map((f) => [f, show(f === "speed" && value?.speed !== undefined ? fromMs(value.speed, unit) : value?.[f])])));
  const [wrong, setWrong] = useState<NumberField[]>([]);
  const label = (f: NumberField) => fmt(s.fields[f], { unit: s.units[unit] });
  return (
    <form
      noValidate
      className="flex flex-col gap-3 pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        const r = readDraft(draft, unit);
        if ("wrong" in r) return setWrong(r.wrong);
        // Uendret ballfart beholdes som den er, så avrundingen i visningen ikke flytter den.
        const same = value?.speed !== undefined && draft.speed === show(fromMs(value.speed, unit));
        onSave(same ? { ...r.numbers, speed: value.speed } : r.numbers);
      }}
    >
      <p className="m-0 text-[13px] text-muted">{s.tip}</p>
      <div className="grid grid-cols-2 gap-3">
        {FIELDS.map((f) => (
          <label key={f} className="flex min-w-0 flex-col gap-1 text-[13px]">
            {label(f)}
            <input
              name={f}
              // Tastaturet for desimaltall på iPhone har ikke minus.
              inputMode={f === "side" ? "text" : "decimal"}
              autoComplete="off"
              aria-invalid={wrong.includes(f)}
              value={draft[f] ?? ""}
              onChange={(e) => (setDraft({ ...draft, [f]: e.target.value }), setWrong(wrong.filter((w) => w !== f)))}
              className={`tabular h-12 w-full min-w-0 rounded-[14px] border bg-white/10 px-3.5 text-[16px] text-white outline-none focus:border-sg-signal ${wrong.includes(f) ? "border-caution" : "border-white/16"}`}
            />
            <span className="text-[12px] text-muted">{s.english[f]}</span>
          </label>
        ))}
      </div>
      <div role="radiogroup" aria-label={s.unitLabel} className="flex items-center gap-2 text-[13px] text-muted">
        {s.unitLabel}
        {SPEED_UNITS.map((u) => (
          <button key={u} type="button" role="radio" aria-checked={u === unit} onClick={() => onUnit(u)} className={`min-h-11 rounded-full px-4 font-semibold ${u === unit ? "bg-white text-on-white" : "glass text-white"}`}>
            {s.units[u]}
          </button>
        ))}
      </div>
      {wrong.length > 0 && (
        <p role="alert" className="m-0 text-[14px] font-semibold text-caution">
          {fmt(s.wrong, { fields: wrong.map(label).join(", ") })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <PillButton type="submit" variant="green">{s.save}</PillButton>
        <PillButton variant="glass" onClick={onCancel}>{s.cancel}</PillButton>
        {value && <PillButton variant="glass" className="ml-auto" onClick={onRemove}>{s.remove}</PillButton>}
      </div>
    </form>
  );
}
