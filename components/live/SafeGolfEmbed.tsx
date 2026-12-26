"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackButton } from "@/components/ui/BackButton";
import { useClub } from "@/components/club/ClubContext";
import { IconLock } from "@/components/ui/icons";
import { luminance } from "@/lib/domain/color";
import { abilitiesMessage, edgeMessage, numbersMessage, parseSafeGolfMessage, safeGolfUrl, settingsMessage, sharingMessage, statusMessage } from "@/lib/domain/safegolfBridge";
import { useSharing } from "@/lib/hooks/useServices";
import { scratchFromSafeGolf } from "@/lib/hooks/usePlayedCourses";
import { useTrackman } from "@/lib/hooks/useTrackman";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import type { LatLng } from "@/lib/domain/types";

/** Hullet man var på da man gikk til TrackMan-siden, så man kommer tilbake dit. Bare i minnet. */
let lastHole: number | null = null;
/** Spør om deling bare én gang hver gang appen åpnes, så lenge man ikke har svart ja eller slått den av. */
let asked = false;
/** Så lenge venter vi på at SafeGolf svarer, før vi viser vår egen linje med veien tilbake. */
const HELLO_WAIT_MS = 6_000;

/**
 * SafeGolf-appen inne i Clubkey. Kart, hull og kamera kommer fra SafeGolf; Clubkey eier den anonyme delingen og butikken.
 * Butikken er et eget lag over rammen (SafeGolfShop): her sies det bare fra om at den skal åpnes. Siden kjenner ALDRI hvem som bruker appen: ikke hent innlogging,
 * kontakt eller bookinger hit (lib/domain/anonymousPosition.ts), og send aldri noe annet enn meldingene i safegolfBridge.ts
 * (nøkkelen for runden, om det deles, tall per kølle og innstillingene, hver for seg) inn i rammen.
 *
 * Banen fyller hele skjermen. Bryteren for delingen og veien tilbake ligger i SafeGolf (Innstillinger på hullet). Linja øverst
 * vises bare når SafeGolf-appen er for gammel til å ha dem, eller ikke svarer.
 */
export function SafeGolfEmbed({ app, startHole, covered, onShop, onSimulate }: { app: string; startHole: number | null; /** Butikken eller slagsimulatoren ligger over. */ covered: boolean; onShop: (hole: number | null) => void; onSimulate: (hole: number, flag: LatLng | null) => void }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const s = useT().live.safegolf;
  const router = useRouter();
  const state = useSharing();
  const frame = useRef<HTMLIFrameElement>(null);
  const [src] = useState(() => safeGolfUrl(app, startHole ?? lastHole));
  const [info, setInfo] = useState(false);
  const [bar, setBar] = useState(false);
  // Feltet bak klokka: bildet går helt opp, og der telefonen ikke lar det, får feltet fargen øverst i bildet.
  const [edge, setEdge] = useState<string | null>(null);
  const [under, setUnder] = useState(true);
  const notch = useRef<HTMLDivElement>(null);
  // Nederst: bak knappene til Safari. En SafeGolf som ikke kjenner til det, stopper over dem.
  const [below, setBelow] = useState(true);
  const foot = useRef<HTMLDivElement>(null);
  useStatusBar(covered ? "--sg-paper" : (edge ?? "--sg-green"), covered ? "dark" : "light", true);

  const active = state === "on" || state === "outside" || state === "starting" || state === "error";
  const origin = new URL(app).origin;
  const tell = useCallback(() => frame.current?.contentWindow?.postMessage(sharingMessage(getServices().safegolf.roundKey()), origin), [origin]);
  const tellState = useCallback(() => frame.current?.contentWindow?.postMessage(statusMessage(state), origin), [origin, state]);
  useEffect(() => void tellState(), [tellState]);
  useEffect(tell, [tell, state]);
  const numbers = useTrackman();
  const tellNumbers = useCallback(() => numbers !== undefined && frame.current?.contentWindow?.postMessage(numbersMessage(numbers?.bag ?? null), origin), [origin, numbers]);
  useEffect(() => void tellNumbers(), [tellNumbers]);
  const start = useCallback(() => {
    getServices().preferences.setShareChoice(true);
    void getServices().safegolf.start(slug);
  }, [slug]);
  // Har man sagt ja før, starter delingen av seg selv. Har man ikke svart, spør vi når banen vises.
  useEffect(() => {
    if (getServices().preferences.getShareChoice() === true && getServices().safegolf.snapshot() === "off") void getServices().safegolf.start(slug);
  }, [slug]);
  useEffect(() => {
    if (covered || asked || getServices().preferences.getShareChoice() !== null) return;
    asked = true;
    if (getServices().safegolf.snapshot() === "off") setInfo(true);
  }, [covered]);
  const tellEdge = useCallback(() => frame.current?.contentWindow?.postMessage(edgeMessage(notch.current?.offsetHeight ?? 0, foot.current?.offsetHeight ?? 0), origin), [origin]);
  useEffect(() => {
    const watch = new ResizeObserver(tellEdge);
    watch.observe(notch.current!);
    watch.observe(foot.current!);
    return () => watch.disconnect();
  }, [tellEdge]);
  const answered = useRef(false);
  useEffect(() => {
    const id = setTimeout(() => !answered.current && setBar(true), HELLO_WAIT_MS);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow) return;
      const m = parseSafeGolfMessage(e.data);
      if (m?.type === "hello") {
        answered.current = true;
        setBar(!m.settings);
        setUnder(m.edge);
        setBelow(m.bottom);
        if (m.edge) tellEdge();
        tell();
        tellState();
        tellNumbers();
        frame.current.contentWindow!.postMessage(abilitiesMessage(Boolean(club.course3d)), origin);
        frame.current.contentWindow!.postMessage(settingsMessage(getServices().preferences.getSafeGolfSettings()), origin);
      }
      if (m?.type === "edge") setEdge(m.color);
      if (m?.type === "share") setInfo(true);
      if (m?.type === "stop") {
        getServices().preferences.setShareChoice(false);
        void getServices().safegolf.stop();
      }
      if (m?.type === "settings") getServices().preferences.setSafeGolfSettings(m.settings);
      // Banekartet på telefonen. Bare hvilken bane det er, og det er den samme for alle i klubben.
      if (m?.type === "played") scratchFromSafeGolf(club.courseId, getServices().clock.now());
      if (m?.type === "close") router.push(`/${club.slug}`);
      if (m?.type === "shop") onShop(m.hole);
      if (m?.type === "simulate" && club.course3d) onSimulate(m.hole, m.flag);
      if (m?.type === "numbers") {
        lastHole = m.hole;
        router.push(`/${club.slug}/meg/trackman?fra=safegolf`);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [origin, tell, tellState, tellNumbers, tellEdge, router, club.slug, club.courseId, club.course3d, onShop, onSimulate]);

  return (
    <div inert={covered} className="absolute inset-0 flex flex-col font-sora text-sg-text">
      <div ref={notch} aria-hidden className={`flex-none ${under || bar ? "invisible absolute" : ""}`} style={{ height: "var(--top)" }} />
      {/* Klokka på telefonen er hvit når appen ligger på hjemskjermen. På lyse sider trenger den en skygge. */}
      {!bar && edge && luminance(edge) > 0.4 && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 bg-linear-to-b from-black/55 to-transparent" style={{ height: "env(safe-area-inset-top)" }} />}
      {bar && <header className="flex items-center gap-2 bg-sg-green px-3 py-1.5" style={{ paddingTop: "calc(6px + var(--top))" }}>
        <BackButton href={`/${club.slug}`} />
        <button type="button" onClick={() => setInfo(true)} className="flex min-h-11 flex-1 items-center gap-2 text-left text-[13px] leading-tight font-semibold">
          <span aria-hidden className={`h-2.5 w-2.5 flex-none rounded-full ${state === "on" ? "bg-sg-signal" : active || state === "denied" ? "bg-caution" : "bg-white/30"}`} />
          <span role="status">{s.short[state]}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (!active) return setInfo(true);
            getServices().preferences.setShareChoice(false);
            void getServices().safegolf.stop();
          }}
          className={`min-h-11 rounded-full px-4 text-[14px] font-bold ${active ? "bg-white text-on-white" : "bg-sg-signal text-sg-green-deep"}`}
        >
          {active ? s.stopShort : s.startShort}
        </button>
      </header>}
      <iframe ref={frame} src={src} title={s.frameTitle} allow="geolocation; fullscreen; autoplay; screen-wake-lock" className="block w-full flex-1 border-0" />
      <div ref={foot} aria-hidden className={`flex-none bg-sg-paper-card ${below ? "invisible absolute" : ""}`} style={{ height: "var(--bottom)" }} />
      {info && <SharingInfo active={active} onClose={() => setInfo(false)} onStart={start} text={s.states[state]} />}
    </div>
  );
}

function SharingInfo({ active, text, onStart, onClose }: { active: boolean; text: string; onStart: () => void; onClose: () => void }) {
  const s = useT().live.safegolf;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        role="dialog"
        aria-modal
        aria-labelledby="deling"
        tabIndex={-1}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-t-[26px] sg-paper p-5"
        style={{ outline: "none", paddingBottom: "calc(20px + var(--bottom))" }}
      >
        <h2 id="deling" className="m-0 flex items-center gap-2 text-[20px] font-bold">
          <IconLock size={20} />
          {s.privacyTitle}
        </h2>
        <p className="m-0 text-[14px]">{active ? text : s.lead}</p>
        <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[13px] text-muted">
          {s.privacy.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {!active && <p className="m-0 text-[13px] font-semibold">{s.remembered}</p>}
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
        <button type="button" onClick={onClose} className="min-h-[50px] rounded-full bg-glass-soft px-5 text-[15px] font-semibold">
          {active ? s.close : s.notNow}
        </button>
      </div>
    </div>
  );
}
