"use client";
import { useEffect, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { CoachSession } from "@/components/training/CoachSession";
import { ExerciseStage } from "@/components/training/ExerciseStage";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconCheck, IconChevronRight, IconCoach } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { hasTraining, NO_TRAINING, type Exercise, type ProNote } from "@/lib/domain/training";
import type { ClubConfig } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { LivePage, LoadGate, Note, useLoad } from "./parts";
import { SwingPlayer } from "./SwingPlayer";

const load = async (club: ClubConfig) => {
  await getServices().account.sync();
  return getServices().portal.training(club.syntriq!.slug, club.test === true);
};
/** Første bilde i videoen vises før den spilles av (iPhone viser ellers en svart flate). */
const poster = (url: string) => `${url}#t=0.1`;

/** Inngangen til øvelsene ved rangeballene. Vises bare når proen har delt noe. */
export function TrainingRow() {
  const club = useClub();
  const s = useT().live.training;
  const [loaded] = useLoad(club.syntriq!.slug, () => load(club));
  if (loaded.state !== "ready" || !hasTraining(loaded.data)) return null;
  const n = loaded.data.exercises.length;
  return (
    <GlassCard className="px-3.5">
      <GlassRow href={`/${club.slug}/ovelser`} icon={IconCoach} title={s.row} sub={n === 0 ? s.rowNone : n === 1 ? s.rowOne : fmt(s.rowSub, { n })} last />
    </GlassCard>
  );
}

/** «Protimer» på Meg: ligger der alltid når klubben har protimer, så man finner det proen har delt. */
export function LessonsRow() {
  const club = useClub();
  const s = useT().live.training;
  const [loaded] = useLoad(club.syntriq!.slug, () => load(club));
  if (!club.features.modules.protime) return null;
  const t = loaded.state === "ready" ? loaded.data : NO_TRAINING;
  const count = (n: number, one: string, some: string) => (n === 0 ? [] : [n === 1 ? one : fmt(some, { n })]);
  const sub = [...count(t.notes.length, s.notesOne, s.notesSome), ...count(t.exercises.length, s.exercisesOne, s.exercisesSome)].join(" · ");
  return (
    <GlassCard className="px-3.5">
      <GlassRow href={`/${club.slug}/ovelser`} icon={IconCoach} title={s.meRow} sub={sub || s.meRowNone} last />
    </GlassCard>
  );
}

/** Det proen har delt: notater, hva man jobber med nå, svingvideo med tegning, og en trening som går gjennom øvelsene én om gangen. */
export function TrainingPage() {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const s = useT().live.training;
  const [loaded, reload] = useLoad(slug, () => load(club));
  const [session, setSession] = useState<{ list: Exercise[]; from: number } | null>(null);
  const [coach, setCoach] = useState<Exercise[] | null>(null);
  return (
    <>
      <LivePage title={s.title} lead={s.lead} back={`/${club.slug}/meg`} bottom="nav">
        <LoadGate of={loaded} retry={reload}>
          {(t) =>
            !hasTraining(t) ? (
              <>
                <Note>{s.empty}</Note>
                {club.features.modules.protime && <PillLink href={`/${club.slug}/book/protime`} className="self-start">{s.book}</PillLink>}
              </>
            ) : (
              <>
                {t.focus.map((f) => (
                  <section key={f.pro + f.text} className="flex flex-col gap-1">
                    <h2 className="m-0 text-[13px] font-semibold text-sg-signal-soft">{s.focus}</h2>
                    <p className="m-0 text-[24px] leading-tight font-semibold whitespace-pre-line">{f.text}</p>
                  </section>
                ))}
                {t.exercises.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {t.exercises.some((e) => e.movement) && (
                      <>
                        <PillButton variant="green" size="lg" onClick={() => setCoach(t.exercises)}>{s.withCoach}</PillButton>
                        <span className="text-center text-[13px] text-muted">{s.withCoachSub}</span>
                      </>
                    )}
                    <PillButton variant={t.exercises.some((e) => e.movement) ? "glass" : "green"} size="lg" onClick={() => setSession({ list: t.exercises, from: 0 })}>{t.exercises.some((e) => e.movement) ? s.withoutCamera : s.start}</PillButton>
                  </div>
                )}
                {t.notes.map((n) => <NoteCard key={n.id} note={n} />)}
                {t.exercises.length > 0 && (
                  <>
                    <SectionHeader title={s.exercises} className="mt-2" />
                    {t.exercises.map((e, i) => (
                      <button key={e.studentId + e.id} type="button" className="glass overflow-hidden rounded-[22px] text-left" onClick={() => setSession({ list: t.exercises, from: i })}>
                        {e.movement ? <ExerciseStage movement={e.movement} card className="h-[360px]" /> : e.video && <video src={poster(e.video)} muted playsInline preload="metadata" tabIndex={-1} className="pointer-events-none block h-[190px] w-full bg-black object-cover" />}
                        <span className={`flex items-center justify-between gap-3 px-4 pb-4 ${e.movement ? "pt-1" : "pt-4"}`}>
                          <span className="flex min-w-0 flex-col">
                            <b className="text-[20px] font-semibold">{e.title}</b>
                            <span className="text-[13px] text-muted">{[e.amount, e.timesTrained === 1 ? s.once : e.timesTrained > 1 ? fmt(s.times, { n: e.timesTrained }) : ""].filter(Boolean).join(" · ")}</span>
                          </span>
                          {e.doneToday ? (
                            <span className="flex flex-none items-center gap-1 text-[13px] font-semibold text-sg-signal-soft">
                              <IconCheck size={16} strokeWidth={2.4} /> {s.doneToday}
                            </span>
                          ) : (
                            <IconChevronRight className="flex-none text-muted" size={20} />
                          )}
                        </span>
                      </button>
                    ))}
                    <p className="m-0 text-[12px] text-muted">{s.seen}</p>
                  </>
                )}
                {t.swings.length > 0 && <SectionHeader title={s.swings} className="mt-2" />}
                {t.swings.map((v) => (
                  <GlassCard key={v.id} as="article" className="flex flex-col gap-3 p-4">
                    <SwingPlayer swing={v} />
                    {v.text && <p className="m-0 text-[15px] whitespace-pre-line">{v.text}</p>}
                    <span className="text-[13px] text-muted">{fmt(s.from, { pro: v.pro })}</span>
                  </GlassCard>
                ))}
                {club.features.modules.protime && <PillLink href={`/${club.slug}/book/protime`} variant="glass" className="mt-2 self-start">{s.book}</PillLink>}
              </>
            )
          }
        </LoadGate>
      </LivePage>
      {coach && (
        <CoachSession
          list={coach}
          onClose={() => {
            setCoach(null);
            reload();
          }}
        />
      )}
      {session && (
        <Session
          {...session}
          onClose={() => {
            setSession(null);
            reload();
          }}
        />
      )}
    </>
  );
}

/** Notatet fra proen. De første linjene vises, så øvelsene ikke havner langt nede. */
function NoteCard({ note: n }: { note: ProNote }) {
  const { live, common } = useT();
  const s = live.training;
  const [open, setOpen] = useState(false);
  const long = n.text.length > 140;
  return (
    <GlassCard as="article" className="flex flex-col gap-2 p-4">
      <span className="flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-[17px] font-semibold">{fmt(s.note, { pro: n.pro })}</h2>
        {n.date !== null && <span className="flex-none text-[13px] text-muted">{formatDate(new Date(n.date), getServices().clock.now(), common)}</span>}
      </span>
      <p className={`m-0 text-[15px] ${long && !open ? "line-clamp-3" : "whitespace-pre-line"}`}>{n.text}</p>
      {long && <button type="button" aria-expanded={open} className="-my-1 min-h-11 self-start text-[14px] font-semibold text-sg-signal-soft" onClick={() => setOpen(!open)}>{open ? s.less : s.more}</button>}
    </GlassCard>
  );
}

/** Treningen uten kamera: én øvelse fyller skjermen, med 3D-figuren (eller proens video) først. */
function Session({ list, from, onClose }: { list: Exercise[]; from: number; onClose: () => void }) {
  const club = useClub();
  const s = useT().live.training;
  const [i, setI] = useState(from);
  const [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const e = list[i] as Exercise | undefined;
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [i]);
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = before);
  }, []);

  function done(exercise: Exercise) {
    // Venter ikke på nettet: på rangen er dekningen ofte dårlig.
    getServices().portal.trained(club.syntriq!.slug, exercise).then(() => setFailed(false), () => setFailed(true));
    setI(i + 1);
  }

  return (
    <div ref={top} role="dialog" aria-modal aria-label={s.title} onKeyDown={(k) => k.key === "Escape" && onClose()} className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-bg px-4" style={{ paddingTop: "calc(12px + env(safe-area-inset-top))", paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}>
      <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-4">
        <div className="flex items-center justify-between">
          <span className="text-[14px] text-muted tabular">{e ? fmt(s.step, { n: i + 1, total: list.length }) : ""}</span>
          <PillButton variant="glass" onClick={onClose}>{s.close}</PillButton>
        </div>
        <div aria-hidden className="flex gap-1.5">
          {list.map((x, n) => (
            <span key={x.studentId + x.id} className={`h-1.5 flex-1 rounded-full ${n < i ? "bg-sg-signal" : n === i ? "bg-white" : "bg-white/20"}`} />
          ))}
        </div>
        {e ? (
          <>
            {e.movement && <ExerciseStage key={e.id} movement={e.movement} className="-mx-4 [&>div:first-child]:h-[46dvh] [&>div:first-child]:flex-none [&>*:not(:first-child)]:mx-4" />}
            {e.video && <video key={`v${e.id}`} src={poster(e.video)} controls autoPlay loop playsInline className="max-h-[42dvh] w-full rounded-[22px] bg-black object-contain" />}
            <div className="flex flex-1 flex-col gap-2">
              <h2 ref={heading} tabIndex={-1} className="m-0 text-[30px] leading-tight font-bold outline-none">{e.title}</h2>
              {e.amount && <span className="text-[22px] font-semibold text-sg-signal-soft">{e.amount}</span>}
              {e.text && <p className="m-0 text-[17px] whitespace-pre-line">{e.text}</p>}
              {e.message && (
                <p className="glass m-0 rounded-[18px] px-4 py-3 text-[15px]">
                  <span className="block text-[12px] text-muted">{fmt(s.from, { pro: e.pro })}</span>
                  {e.message}
                </p>
              )}
            </div>
            {failed && <p role="alert" className="m-0 text-[13px]">{s.notSaved}</p>}
            <div className="flex flex-col gap-2">
              <PillButton variant="green" size="lg" onClick={() => done(e)}>{i === list.length - 1 ? s.last : s.done}</PillButton>
              {i < list.length - 1 && <PillButton variant="glass" onClick={() => setI(i + 1)}>{s.skip}</PillButton>}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconCheck size={36} strokeWidth={2.6} /></span>
            <h2 ref={heading} tabIndex={-1} className="m-0 text-[30px] font-bold outline-none">{s.finished}</h2>
            <p className="m-0 text-[15px] text-muted">{s.finishedText}</p>
            {failed && <p role="alert" className="m-0 text-[13px]">{s.notSaved}</p>}
            <PillButton onClick={onClose}>{s.close}</PillButton>
            <PillButton variant="glass" onClick={() => setI(0)}>{s.again}</PillButton>
          </div>
        )}
      </div>
    </div>
  );
}
