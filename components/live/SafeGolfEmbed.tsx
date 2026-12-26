"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { useClub } from "@/components/club/ClubContext";
import { IconLock } from "@/components/ui/icons";
import { numbersMessage, parseSafeGolfMessage, safeGolfUrl, sharingMessage } from "@/lib/domain/safegolfBridge";
import { useSharing } from "@/lib/hooks/useServices";
import { useTrackman } from "@/lib/hooks/useTrackman";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";

/** Hullet man var på da man gikk til TrackMan-siden, så man kommer tilbake dit. Bare i minnet. */
let lastHole: number | null = null;

/**
 * SafeGolf-appen inne i Clubkey. Kart, hull og kamera kommer fra SafeGolf; Clubkey eier den anonyme delingen og butikken.
 * Butikken er et eget lag over rammen (SafeGolfShop): her sies det bare fra om at den skal åpnes. Siden kjenner ALDRI hvem som bruker appen: ikke hent innlogging,
 * kontakt eller bookinger hit (lib/domain/anonymousPosition.ts), og send aldri noe annet enn sharingMessage og numbersMessage
 * (bare tall per kølle, hver for seg) inn i rammen.
 */
export function SafeGolfEmbed({ app, startHole, covered, onShop }: { app: string; startHole: number | null; /** Butikken ligger over. */ covered: boolean; onShop: (hole: number | null) => void }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const s = useT().live.safegolf;
  const router = useRouter();
  const state = useSharing();
  const frame = useRef<HTMLIFrameElement>(null);
  const [src] = useState(() => safeGolfUrl(app, startHole ?? lastHole));
  const [info, setInfo] = useState(false);
  useStatusBar(covered ? "--sg-paper" : "--sg-green", covered ? "dark" : "light");

  const active = state === "on" || state === "outside" || state === "starting" || state === "error";
  const origin = new URL(app).origin;
  const tell = useCallback(() => frame.current?.contentWindow?.postMessage(sharingMessage(getServices().safegolf.roundKey()), origin), [origin]);
  useEffect(tell, [tell, state]);
  const numbers = useTrackman();
  const tellNumbers = useCallback(() => numbers !== undefined && frame.current?.contentWindow?.postMessage(numbersMessage(numbers?.bag ?? null), origin), [origin, numbers]);
  useEffect(() => void tellNumbers(), [tellNumbers]);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const m = parseSafeGolfMessage(e.data);
      if (m?.type === "hello") {
        tell();
        tellNumbers();
      }
      if (m?.type === "share") setInfo(true);
      if (m?.type === "shop") onShop(m.hole);
      if (m?.type === "numbers") {
        lastHole = m.hole;
        router.push(`/${club.slug}/meg/trackman?fra=safegolf`);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [origin, tell, tellNumbers, router, club.slug, onShop]);

  return (
    <div inert={covered} className="fixed inset-0 flex flex-col bg-sg-green font-sora text-sg-text">
      <header className="flex items-center gap-2 px-3 py-1.5" style={{ paddingTop: "calc(6px + env(safe-area-inset-top))" }}>
        <BackButton href={`/${club.slug}`} />
        <button type="button" onClick={() => setInfo(true)} className="flex min-h-11 flex-1 items-center gap-2 text-left text-[13px] leading-tight font-semibold">
          <span aria-hidden className={`h-2.5 w-2.5 flex-none rounded-full ${state === "on" ? "bg-sg-signal" : active || state === "denied" ? "bg-caution" : "bg-white/30"}`} />
          <span role="status">{s.short[state]}</span>
        </button>
        <button
          type="button"
          onClick={() => (active ? void getServices().safegolf.stop() : setInfo(true))}
          className={`min-h-11 rounded-full px-4 text-[14px] font-bold ${active ? "bg-white text-on-white" : "bg-sg-signal text-sg-green-deep"}`}
        >
          {active ? s.stopShort : s.startShort}
        </button>
      </header>
      <iframe ref={frame} src={src} title={s.frameTitle} allow="geolocation; fullscreen; autoplay" className="block w-full flex-1 border-0" />
      {info && <SharingInfo active={active} onClose={() => setInfo(false)} onStart={() => void getServices().safegolf.start(slug)} text={s.states[state]} />}
    </div>
  );
}

function SharingInfo({ active, text, onStart, onClose }: { active: boolean; text: string; onStart: () => void; onClose: () => void }) {
  const s = useT().live.safegolf;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        role="dialog"
        aria-modal
        aria-labelledby="deling"
        tabIndex={-1}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-t-[26px] bg-sg-green-deep p-5"
        style={{ outline: "none", paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}
      >
        <h2 id="deling" className="m-0 flex items-center gap-2 text-[20px] font-bold">
          <IconLock size={20} />
          {s.privacyTitle}
        </h2>
        <p className="m-0 text-[14px]">{active ? text : s.lead}</p>
        <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[13px] text-sg-text-muted">
          {s.privacy.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {!active && (
          <button
            type="button"
            onClick={() => {
              onStart();
              onClose();
            }}
            className="min-h-[54px] rounded-full bg-sg-signal px-5 text-[16px] font-bold text-sg-green-deep"
          >
            {s.start}
          </button>
        )}
        <button type="button" onClick={onClose} className="min-h-[50px] rounded-full bg-white/12 px-5 text-[15px] font-semibold">
          {active ? s.close : s.notNow}
        </button>
      </div>
    </div>
  );
}
