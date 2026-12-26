"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { LivePage, LoadGate, Note, useLoad } from "@/components/live/parts";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconCoach, IconFlag } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { AnalysisFailed, analysisBody, forShot, NO_ANSWERS, SHOTS, showsAiTrainer, stillsToSend, type AiTrainerInfo, type Answers, type Clip, type Shot, type Still } from "@/lib/domain/aiTrainer";
import { BookingRejected } from "@/lib/domain/portal";
import { formatDate, formatKr } from "@/lib/format";
import { useAiHistory, type SavedAnalysis } from "@/lib/hooks/useAiHistory";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { leaveTo } from "@/lib/leave";
import { getServices } from "@/lib/services";
import { FilmStep } from "./FilmStep";
import { ShotArt } from "./parts";
import { QuestionsStep } from "./QuestionsStep";
import { ResultView } from "./ResultView";
import { ReviewStep } from "./ReviewStep";

/** Raden på Meg, over «Protimer». Vises bare når klubben selger AI-treneren, eller når man har noe igjen. */
export function AiTrainerRow() {
  const club = useClub();
  const s = useT().live.aiTrainer;
  const [loaded] = useLoad(club.syntriq!.slug, () => getServices().aiTrainer.info(club.syntriq!.slug));
  if (loaded.state !== "ready" || !showsAiTrainer(loaded.data)) return null;
  const { left } = loaded.data;
  return (
    <GlassCard className="px-3.5">
      <GlassRow href={`/${club.slug}/ai-trener`} icon={IconCoach} title={s.title} sub={left === 1 ? s.leftOne : left > 1 ? fmt(s.left, { n: left }) : s.rowSub} last />
    </GlassCard>
  );
}

type Step = "start" | "film" | "questions" | "review" | "waiting" | "bad" | "result";

/** Film slaget, svar på noen spørsmål, og få råd fra en AI. Betales per gang eller med abonnement. */
export function AiTrainerPage() {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const s = useT().live.aiTrainer;
  const router = useRouter();
  const params = useSearchParams();
  const paid = params.get("avbrutt") === "1" ? null : params.get("id");
  const back = paid !== null || params.get("abo") === "1";
  const [loaded, reload] = useLoad(slug, async () => {
    const { aiTrainer, account } = getServices();
    await account.sync();
    // Stripe er fasit: spør når man kommer tilbake fra betalingen, og når man har et abonnement.
    if (back) await aiTrainer.refresh(slug, paid ?? undefined).catch(() => {});
    const info = await aiTrainer.info(slug);
    if (back || !info.sub) return info;
    await aiTrainer.refresh(slug).catch(() => {});
    return aiTrainer.info(slug);
  });
  const history = useAiHistory(slug);
  const [step, setStep] = useState<Step>("start");
  const [shot, setShot] = useState<Shot>("jern");
  const [clips, setClips] = useState<Clip[]>([]);
  const [answers, setAnswers] = useState<Answers>(NO_ANSWERS);
  const [error, setError] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [shown, setShown] = useState<{ saved: SavedAnalysis; stills: Still[] } | null>(null);
  // Den samme id-en til svaret er her, så et nytt forsøk ikke koster en analyse til.
  const request = useRef("");

  const go = (to: Step) => {
    setStep(to);
    setError(null);
    window.scrollTo(0, 0);
  };
  function choose(x: Shot) {
    if (x !== shot) setClips([]);
    setShot(x);
    setAnswers(forShot(answers, x));
    request.current = "";
    go("film");
  }
  async function send() {
    request.current ||= crypto.randomUUID();
    const id = request.current;
    go("waiting");
    try {
      const result = await getServices().aiTrainer.analyse(slug, analysisBody(id, shot, answers, clips));
      request.current = "";
      if (!result.ok) {
        setWhy(result.why);
        return go("bad");
      }
      const saved = { id, at: getServices().clock.now(), shot, result };
      history.save(saved);
      setShown({ saved, stills: stillsToSend(shot, clips) });
      setClips([]);
      go("result");
    } catch (e) {
      const reason = e instanceof AnalysisFailed ? e.reason : "nede";
      if (reason !== "nede" && reason !== "pagar") request.current = "";
      go("review");
      setError(s.errors[reason]);
    }
  }
  function home() {
    go("start");
    setShown(null);
    reload();
  }

  const title = step === "result" && shown ? s.shots[shown.saved.shot].name : s.title;
  return (
    <LivePage title={title} lead={step === "start" ? s.lead : step === "result" ? s.resultLead : s.shots[shot].name} back={`/${club.slug}/meg`} bottom="nav">
      {step !== "start" && step !== "waiting" && (
        <PillButton variant="glass" className="self-start" onClick={() => (step === "questions" ? go("film") : step === "review" ? go("questions") : home())}>{step === "result" || step === "bad" ? s.toStart : s.back}</PillButton>
      )}
      {step === "start" && (
        <LoadGate of={loaded} retry={reload}>
          {(info) => <Start info={info} returned={back} list={history.list} onChoose={choose} onOpen={(saved) => (setShown({ saved, stills: [] }), go("result"))} onRemove={history.remove} onChange={() => {
            if (back) router.replace(`/${club.slug}/ai-trener`);
            reload();
          }} />}
        </LoadGate>
      )}
      {step === "film" && <FilmStep shot={shot} clips={clips} onClips={(c) => {
        request.current = "";
        setClips(c);
      }} onNext={() => go("questions")} />}
      {step === "questions" && <QuestionsStep shot={shot} value={answers} onChange={(a) => {
        request.current = "";
        setAnswers(a);
      }} onNext={() => go("review")} />}
      {step === "review" && <ReviewStep shot={shot} clips={clips} error={error} onSend={() => void send()} />}
      {step === "waiting" && <Waiting />}
      {step === "bad" && (
        <>
          <GlassCard className="flex flex-col gap-2 p-4 text-[15px]">
            <h2 className="m-0 text-[20px] font-semibold">{s.badTitle}</h2>
            <p role="alert" className="m-0">{why}</p>
            <p className="m-0 text-muted">{s.badFree}</p>
          </GlassCard>
          <PillButton variant="green" size="lg" onClick={() => (setClips([]), go("film"))}>{s.filmAgain}</PillButton>
        </>
      )}
      {step === "result" && shown && <ResultView saved={shown.saved} stills={shown.stills} />}
    </LivePage>
  );
}

function Waiting() {
  const s = useT().live.aiTrainer;
  const [i, setI] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setI((n) => Math.min(n + 1, s.waiting.length - 1)), 7000);
    return () => clearInterval(timer);
  }, [s]);
  return (
    <GlassCard className="flex flex-col items-center gap-4 px-4 py-12 text-center">
      <span aria-hidden className="h-14 w-14 animate-spin rounded-full border-4 border-white/20 border-t-sg-signal motion-reduce:animate-none" />
      <p role="status" className="m-0 text-[19px] font-semibold">{s.waiting[i]}</p>
      <p className="m-0 text-[14px] text-muted">{s.waitNote}</p>
    </GlassCard>
  );
}

function Start({ info, returned, list, onChoose, onOpen, onRemove, onChange }: { info: AiTrainerInfo; returned: boolean; list: SavedAnalysis[]; onChoose: (s: Shot) => void; onOpen: (a: SavedAnalysis) => void; onRemove: (id: string) => void; onChange: () => void }) {
  const t = useT();
  const s = t.live.aiTrainer;
  const buy = useRef<HTMLDivElement>(null);
  return (
    <>
      {info.left > 0 && <p role="status" className="m-0 self-start rounded-full bg-sg-signal px-4 py-2 text-[14px] font-bold text-sg-green-deep">{info.left === 1 ? s.leftOne : fmt(s.left, { n: info.left })}</p>}
      {returned && info.left === 0 && <Note>{s.notPaid}</Note>}
      {!info.open && info.left === 0 ? (
        <Note>{s.closed}</Note>
      ) : (
        <>
          <SectionHeader title={s.choose} />
          <div className="grid grid-cols-2 gap-2.5">
            {SHOTS.map((x) => (
              <button key={x} type="button" className="glass flex flex-col gap-1 rounded-[22px] p-3.5 text-left" onClick={() => (info.left > 0 ? onChoose(x) : buy.current?.scrollIntoView({ behavior: "smooth", block: "center" }))}>
                <ShotArt shot={x} />
                <b className="text-[17px] font-semibold">{s.shots[x].name}</b>
                <span className="text-[13px] text-muted">{s.shots[x].sub}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div ref={buy} className="flex flex-col gap-3">
        <Buy info={info} onChange={onChange} />
      </div>
      <GlassCard className="flex flex-col gap-3 p-4">
        <h2 className="m-0 text-[17px] font-semibold">{s.howTitle}</h2>
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0 text-[14px]">
          {s.how.map((h, i) => <li key={h} className="flex gap-3"><b className="grid h-7 w-7 flex-none place-items-center rounded-full bg-glass-soft tabular">{i + 1}</b><span className="self-center">{h}</span></li>)}
        </ol>
        <p className="m-0 border-t border-divider pt-3 text-[13px] text-muted">{s.disclaimer}</p>
      </GlassCard>
      {list.length > 0 && (
        <>
          <SectionHeader title={s.earlier} />
          <GlassCard className="px-3.5">
            {list.map((a, i) => (
              <div key={a.id} className={`flex items-center gap-2 ${i < list.length - 1 ? "border-b border-divider" : ""}`}>
                <div className="min-w-0 flex-1"><GlassRow icon={IconFlag} title={s.shots[a.shot].name} sub={`${formatDate(new Date(a.at), getServices().clock.now(), t.common)} · ${a.result.tips[0]!.title}`} onClick={() => onOpen(a)} last /></div>
                <button type="button" className="min-h-11 px-2 text-[13px] text-muted underline" aria-label={fmt(s.removeLabel, { shot: s.shots[a.shot].name })} onClick={() => onRemove(a.id)}>{s.remove}</button>
              </div>
            ))}
          </GlassCard>
          <p className="m-0 text-[12px] text-muted">{s.earlierNote}</p>
        </>
      )}
    </>
  );
}

function Buy({ info, onChange }: { info: AiTrainerInfo; onChange: () => void }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live.aiTrainer;
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // I appen fra App Store og Google Play må slike kjøp gå gjennom butikken deres. Det er ikke bygd.
  const inStoreApp = typeof window !== "undefined" && "Capacitor" in window;
  const { sub } = info;

  async function act(what: () => Promise<string | null | void>) {
    setBusy(true);
    setError(null);
    try {
      const url = await what();
      if (!url) return onChange();
      leaveTo(url);
      setTimeout(() => setBusy(false), 4000);
      return;
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
    }
    setBusy(false);
  }
  useEffect(() => setBusy(false), [info]);
  const buy = (what: "one" | "sub") => act(() => getServices().aiTrainer.buy(slug, what, info, `/${club.slug}/ai-trener`));

  return (
    <>
      {sub && (
        <GlassCard className="flex flex-col gap-2 p-4 text-[14px]">
          <span className="flex items-baseline justify-between gap-3"><b className="text-[17px] font-semibold">{s.subTitle}</b><span>{fmt(s.perMonth, { price: formatKr(sub.priceNok) })}</span></span>
          <span className={sub.failed ? "text-warn" : "text-muted"}>
            {sub.failed ? s.subFailed : sub.until ? fmt(sub.ending ? s.subEnds : s.subRenews, { date: new Date(sub.until).toLocaleDateString("nb-NO", { day: "numeric", month: "long" }), n: sub.count }) : ""}
          </span>
          {!sub.ending && (asking ? (
            <div className="flex gap-2">
              <PillButton disabled={busy} onClick={() => act(() => getServices().aiTrainer.cancel(slug))}>{s.cancelSure}</PillButton>
              <PillButton variant="glass" onClick={() => setAsking(false)}>{s.cancelKeep}</PillButton>
            </div>
          ) : <PillButton variant="glass" className="self-start" onClick={() => setAsking(true)}>{s.cancel}</PillButton>)}
        </GlassCard>
      )}
      {info.open && (inStoreApp ? <Note>{s.notInApp}</Note> : (
        <>
          <SectionHeader title={info.left > 0 ? s.buyMore : s.buyTitle} />
          {!sub && !info.test && (
            <GlassCard className="flex flex-col gap-3 border-sg-signal/60 p-4">
              <span className="flex items-start justify-between gap-3">
                <span className="flex flex-col"><b className="text-[18px] font-semibold">{s.subTitle}</b><span className="text-[13px] text-muted">{fmt(s.subSub, { n: info.subCount })}</span></span>
                <span className="flex-none text-right"><b className="text-[22px] font-bold tabular">{formatKr(info.subNok)}</b><span className="block text-[12px] text-muted">{s.month}</span></span>
              </span>
              <PillButton variant="green" size="lg" disabled={busy} onClick={() => buy("sub")}>{busy ? t.live.pay.opening : s.subBuy}</PillButton>
              <span className="text-[12px] text-muted">{fmt(s.subTerms, { price: formatKr(info.subNok) })}</span>
            </GlassCard>
          )}
          <GlassCard className="flex items-center justify-between gap-3 p-4">
            <span className="flex flex-col"><b className="text-[17px] font-semibold">{s.one}</b><span className="text-[13px] text-muted">{info.test ? s.testBuy : formatKr(info.priceNok)}</span></span>
            <PillButton disabled={busy} onClick={() => buy("one")}>{s.buy}</PillButton>
          </GlassCard>
          <span className="text-[12px] text-muted">{club.test ? t.live.pay.testMode : t.live.pay.toClub}</span>
        </>
      ))}
      {error && <p role="alert" className="m-0 text-[14px] text-warn">{error}</p>}
    </>
  );
}
