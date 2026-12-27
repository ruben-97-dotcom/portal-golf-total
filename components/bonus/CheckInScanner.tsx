"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { IconCheck, IconClock } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { readCheckIn, type CheckIn } from "@/lib/domain/bonus";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { Overlay } from "./parts";

const SCAN_MS = 180;
/** Lange siden av bildet som leses. Nok til en QR-kode på en skjerm, og raskt på eldre telefoner. */
const SCAN_PX = 640;

/**
 * Leser QR-koden på skjermen i klubbhuset. Bildet leses på telefonen (jsQR) og verken lagres eller sendes: bare koden sendes, med
 * økten. `code`: man kom hit fra kamera-appen, og koden er alt lest.
 */
export function CheckInScanner({ code: given, onClose }: { code?: string; onClose: () => void }) {
  const club = useClub();
  const t = useT();
  const s = t.live.bonus.scan;
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<"starting" | "looking" | "denied" | "checking" | CheckIn | "failed">(given ? "checking" : "starting");
  const [other, setOther] = useState(false);
  const [run, setRun] = useState(0);
  const slug = club.syntriq!.slug;

  const check = useCallback(
    async (code: string) => {
      setPhase("checking");
      setPhase(await getServices().bonus.checkIn(slug, code).catch(() => "failed" as const));
    },
    [slug],
  );

  // Koden fra lenken brukes én gang, også når React kjører effekten to ganger.
  const used = useRef(false);
  useEffect(() => {
    if (!given || used.current) return;
    used.current = true;
    void check(given);
  }, [given, check]);

  const camera = !given || run > 0;
  useEffect(() => {
    if (!camera) return;
    let on = true;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout>;
    const stop = () => {
      on = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((x) => x.stop());
    };
    void (async () => {
      setPhase("starting");
      setOther(false);
      try {
        const [{ default: jsQR }, media] = await Promise.all([import("jsqr"), navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })]);
        stream = media;
        if (!on) return stop();
        const v = video.current!;
        v.srcObject = media;
        await v.play().catch(() => {});
        setPhase("looking");
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const look = () => {
          if (!on) return;
          if (v.videoWidth > 0) {
            const k = Math.min(1, SCAN_PX / Math.max(v.videoWidth, v.videoHeight));
            canvas.width = Math.round(v.videoWidth * k);
            canvas.height = Math.round(v.videoHeight * k);
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const found = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
            const read = found && readCheckIn(found.data, club.slug);
            if (read && read !== "other") {
              stop();
              return void check(read.code);
            }
            if (read) setOther(true);
          }
          timer = setTimeout(look, SCAN_MS);
        };
        look();
      } catch {
        if (on) setPhase("denied");
        stop();
      }
    })();
    return stop;
  }, [camera, run, club.slug, check]);

  const looking = phase === "starting" || phase === "looking";
  const result = phase === "new" || phase === "already" || phase === "old" || phase === "notJoined" || phase === "wait" ? phase : null;
  const good = result === "new" || result === "already";
  return (
    <Overlay label={s.title} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="m-0 text-[28px] font-bold">{s.title}</h2>
        <PillButton variant="glass" onClick={onClose}>{t.common.close}</PillButton>
      </div>
      {looking && (
        <>
          <p className="m-0 text-[16px]">{s.text}</p>
          <div className="relative min-h-[300px] flex-1 overflow-hidden rounded-[26px] bg-black">
            <video ref={video} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
            <span aria-hidden className="absolute top-1/2 left-1/2 aspect-square w-[min(68%,300px)] -translate-x-1/2 -translate-y-1/2 rounded-[28px] border-4 border-white/90" />
            {phase === "starting" && <span role="status" className="absolute inset-0 grid place-items-center text-[15px]">{s.starting}</span>}
          </div>
          <p role={other ? "alert" : undefined} className={`m-0 text-center text-[13px] ${other ? "font-semibold" : "text-muted"}`}>{other ? s.other : s.privacy}</p>
        </>
      )}
      {!looking && (
        <div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          {phase === "checking" ? (
            <p className="m-0 animate-pulse text-[20px] font-semibold">{s.checking}</p>
          ) : (
            <>
              <span className={`grid h-[84px] w-[84px] place-items-center rounded-full ${good ? "ck-pop bg-sg-signal text-sg-green-deep" : "bg-glass-soft"}`}>{good ? <IconCheck size={42} strokeWidth={2.6} /> : <IconClock size={38} />}</span>
              <h3 className="m-0 text-[30px] leading-tight font-bold">{result ? s.result[result] : t.live.bonus.scan.title}</h3>
              <p className="m-0 max-w-[320px] text-[15px] text-muted">{result ? s.sub[result] : phase === "denied" ? s.denied : t.live.offline}</p>
              <PillButton variant={good ? "green" : "white"} size="lg" className="mt-2" onClick={good || result === "notJoined" ? onClose : () => setRun(run + 1)}>{good || result === "notJoined" ? s.done : s.again}</PillButton>
            </>
          )}
        </div>
      )}
    </Overlay>
  );
}
