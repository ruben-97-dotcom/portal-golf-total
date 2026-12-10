"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconBucket, IconCheck, IconWarn } from "@/components/ui/icons";
import { formatKr } from "@/lib/format";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { DEMO_RANGE, getDemoRangePurchase, type DemoRangePurchase } from "@/lib/preview/demoData";
import { useClub } from "./ClubContext";
import { Screen } from "./Screen";

type Phase = "ready" | "coming" | "done";

/**
 * Etter kjøpet av baller: kvittering, en tydelig beskjed om å sette kurven under maskinen, en avkrysning for at
 * kurven står der, og «Hent baller». Først da slipper maskinen ut ballene (her: en nedtelling i demoen).
 * FORHÅNDSVISNING MED DEMODATA: ingen ballmaskin er koblet til (BallMachineAdapter kommer i fase 4).
 */
export function RangeFetchPage() {
  const club = useClub();
  const t = useT();
  const f = t.rangeFetch;
  useStatusBar("--ck-bg", "light");
  const fallback = DEMO_RANGE.buckets.find((b) => b.id === "full")!;
  const [p] = useState<DemoRangePurchase>(() => getDemoRangePurchase() ?? { bucket: "full", balls: fallback.balls, priceNok: fallback.priceNok, paidWith: "balance" });
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState<Phase>("ready");
  const [count, setCount] = useState(0);
  const size = p.bucket === "half" ? t.range.half : t.range.full;

  // Demo: ballene «kommer» på ca. 5 sekunder.
  useEffect(() => {
    if (phase !== "coming") return;
    const step = Math.max(1, Math.round(p.balls / 25));
    const id = window.setInterval(() => {
      setCount((c) => {
        const n = Math.min(p.balls, c + step);
        if (n >= p.balls) {
          window.clearInterval(id);
          setPhase("done");
        }
        return n;
      });
    }, 200);
    return () => window.clearInterval(id);
  }, [phase, p.balls]);

  return (
    <Screen image={club.images.ballmaskin}>
      <div className="flex items-center justify-between px-4" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
        <BackButton href={`/${club.slug}/baller`} />
        <DemoBadge tone="onPhoto" />
      </div>
      <main className="mt-4 flex flex-col gap-3.5 px-4 pb-6">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-sg-signal text-sg-green-deep">
            <IconCheck size={24} strokeWidth={2.8} />
          </span>
          <span className="flex flex-col">
            <h1 className="m-0 text-[26px] leading-tight font-bold headline">{f.title}</h1>
            <span className="text-[13px] text-muted">
              {fmt(f.receipt, { size, balls: p.balls, price: formatKr(p.priceNok) })} · {p.paidWith === "balance" ? f.paidBalance : f.paidVipps}
            </span>
          </span>
        </div>

        {/* Maskinen og kurven: ballene faller ned i kurven mens de kommer. */}
        <GlassCard className="flex flex-col items-center gap-0 px-4 pt-4 pb-3" aria-hidden>
          <span className="flex h-[70px] w-[150px] flex-col items-center justify-end rounded-[14px] border border-white/15 bg-white/10 pb-2">
            <span className="text-[11px] font-semibold tracking-[0.08em] text-white/60 uppercase">{f.machine}</span>
            <span className="mt-1 h-2.5 w-12 rounded-full bg-black/60" />
          </span>
          <span className="relative h-[54px] w-12">
            {phase === "coming" &&
              [0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className="absolute top-0 h-2.5 w-2.5 animate-drop rounded-full bg-white"
                  style={{ left: `${10 + (i % 2) * 14}px`, animationDelay: `${i * 0.2}s` }}
                />
              ))}
            {phase === "ready" && <span className="absolute inset-x-0 top-1 mx-auto h-[44px] w-0 border-l-2 border-dashed border-warn/80" />}
          </span>
          <IconBucket size={78} full={phase === "done" || (phase === "coming" && count > p.balls / 2)} />
        </GlassCard>

        {phase === "ready" && (
          <>
            <div className="flex items-start gap-3 rounded-[18px] border-[1.5px] border-warn/70 bg-warn/14 px-3.5 py-3">
              <IconWarn size={24} className="mt-0.5 flex-none text-warn" />
              <span className="flex flex-col gap-0.5">
                <b className="text-[17px] leading-tight font-bold">{f.warnTitle}</b>
                <span className="text-[13px] text-white/85">{f.warnText}</span>
              </span>
            </div>
            <GlassCard className="flex flex-col gap-2.5 p-3.5">
              {f.steps.map((s, i) => (
                <div key={s} className="flex items-center gap-3 text-[14px]">
                  <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-sg-signal/18 text-[13px] font-bold text-sg-signal-soft">{i + 1}</span>
                  {s}
                </div>
              ))}
            </GlassCard>
            <label className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-[18px] px-4 ${ready ? "bg-white text-on-white" : "glass"}`}>
              <input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} className="peer sr-only" />
              <span className={`grid h-7 w-7 flex-none place-items-center rounded-[8px] border-2 peer-focus-visible:outline peer-focus-visible:outline-3 ${ready ? "border-sg-green bg-sg-green text-white" : "border-white/50"}`}>
                {ready && <IconCheck size={16} strokeWidth={3} />}
              </span>
              <b className="text-[16px] font-semibold">{f.confirm}</b>
            </label>
            <button
              type="button"
              disabled={!ready}
              onClick={() => setPhase("coming")}
              className="flex min-h-[64px] items-center justify-center gap-2 rounded-full bg-sg-signal text-[19px] font-bold text-sg-green-deep transition active:scale-[0.98] disabled:opacity-45"
            >
              <IconBucket size={28} full />
              {f.get}
            </button>
            {!ready && <p className="m-0 -mt-1 text-center text-[12px] text-white/70">{f.getHint}</p>}
          </>
        )}

        {phase === "coming" && (
          <div className="flex flex-col items-center gap-1 py-2 text-center" aria-live="polite">
            <b className="text-[22px] font-bold">{f.coming}</b>
            <span className="text-[14px] text-muted tabular">{fmt(f.count, { n: count, total: p.balls })}</span>
            <span className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <span className="block h-full rounded-full bg-sg-signal transition-[width]" style={{ width: `${(count / p.balls) * 100}%` }} />
            </span>
          </div>
        )}

        {phase === "done" && (
          <div className="flex flex-col gap-3" aria-live="polite">
            <div className="flex flex-col items-center gap-1 py-1 text-center">
              <b className="text-[24px] font-bold">{f.done}</b>
              <span className="text-[14px] text-muted">{f.doneText}</span>
            </div>
            <Link href={`/${club.slug}`} className="flex min-h-[54px] items-center justify-center rounded-full bg-white text-[16px] font-bold text-on-white">
              {f.home}
            </Link>
            <Link href={`/${club.slug}/baller`} className="glass flex min-h-[50px] items-center justify-center rounded-full text-[15px] font-semibold">
              {f.again}
            </Link>
          </div>
        )}
      </main>
    </Screen>
  );
}
