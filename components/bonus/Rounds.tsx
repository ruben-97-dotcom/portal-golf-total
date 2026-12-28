"use client";
import { useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { useAction } from "@/components/live/AccountParts";
import { Note } from "@/components/live/parts";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconFlag } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { BonusRounds } from "@/lib/domain/bonus";
import { capitalize, formatLongDate } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { Overlay } from "./parts";

/** Det egne samtykket til golfrunder. Åpnes bare når man selv trykker på en utfordring med runder, og et nei lagres ikke. */
export function RoundsConsent({ version, onClose }: { version: number; onClose: () => void }) {
  const slug = useClub().syntriq!.slug;
  const s = useT().live.bonus.rounds.consent;
  const { busy, error, run } = useAction();
  return (
    <Overlay label={s.title} onClose={onClose}>
      <div className="flex flex-1 flex-col justify-center gap-5 pb-10">
        <span aria-hidden className="grid h-16 w-16 place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconFlag size={30} /></span>
        <h2 className="m-0 text-[30px] leading-tight font-bold">{s.title}</h2>
        <p className="m-0 text-[17px] leading-relaxed">{s.text}</p>
        {error && <p role="alert" className="m-0 text-[14px]">{error}</p>}
        <div className="mt-2 grid grid-cols-2 gap-3">
          <PillButton variant="glass" size="lg" disabled={busy} onClick={onClose}>{s.no}</PillButton>
          <PillButton variant="glass" size="lg" disabled={busy} onClick={() => run(async () => (await getServices().bonus.consent(slug, version), onClose()))}>{busy ? s.busy : s.yes}</PillButton>
        </div>
      </div>
    </Overlay>
  );
}

type Asking = { id: string } | "all" | "off" | null;

/** Rundene man har spilt. Man kan slette én, alle, eller slå av helt. */
export function MyRounds({ of: r }: { of: BonusRounds }) {
  const slug = useClub().syntriq!.slug;
  const s = useT().live.bonus.rounds;
  const [asking, setAsking] = useState<Asking>(null);
  const { busy, error, run } = useAction();
  const go = () =>
    run(async () => {
      const b = getServices().bonus;
      await (asking === "off" ? b.withdraw(slug) : b.deleteRounds(slug, asking && asking !== "all" ? asking.id : undefined));
      setAsking(null);
    });
  const sure = (text: string, yes: string) => (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[14px]">{text}</p>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <PillButton disabled={busy} onClick={go}>{busy ? s.busy : yes}</PillButton>
        <PillButton variant="glass" disabled={busy} onClick={() => setAsking(null)}>{s.no}</PillButton>
      </div>
    </div>
  );
  const link = "min-h-11 text-[14px] font-semibold text-muted underline underline-offset-4";
  return (
    <>
      <SectionHeader title={s.title} className="mt-3" />
      {r.list.length === 0 && <Note>{s.none}</Note>}
      {r.list.length > 0 && (
        <GlassCard className="px-4 py-1">
          <ul className="flex flex-col">
            {r.list.map((x) => {
              const date = formatLongDate(Date.parse(`${x.day}T12:00:00Z`));
              return (
                <li key={x.id} className="flex flex-col gap-2 border-b border-divider py-2.5 last:border-b-0">
                  <span className="flex items-center gap-3">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <b className="text-[15px] leading-tight font-semibold">{capitalize(date)}</b>
                      <span className="text-[13px] text-muted">{[x.course, fmt(s.row, { holes: x.holes, hour: String(x.hour).padStart(2, "0") })].filter(Boolean).join(" · ")}</span>
                    </span>
                    <button type="button" aria-label={fmt(s.removeLabel, { date })} disabled={busy} onClick={() => setAsking({ id: x.id })} className={link}>{s.remove}</button>
                  </span>
                  {typeof asking === "object" && asking?.id === x.id && sure(s.removeSure, s.yes)}
                </li>
              );
            })}
          </ul>
        </GlassCard>
      )}
      <p className="m-0 text-[13px] text-muted">{s.privacy}</p>
      {asking === "all" || asking === "off" ? (
        <GlassCard className="p-4">{asking === "all" ? sure(s.allSure, s.yes) : sure(s.offSure, s.offYes)}</GlassCard>
      ) : (
        <div className="flex flex-wrap gap-x-5">
          {r.list.length > 1 && <button type="button" onClick={() => setAsking("all")} className={link}>{s.all}</button>}
          <button type="button" onClick={() => setAsking("off")} className={link}>{s.off}</button>
        </div>
      )}
    </>
  );
}
