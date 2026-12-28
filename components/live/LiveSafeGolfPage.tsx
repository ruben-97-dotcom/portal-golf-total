"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { SafeGolfLogo } from "@/components/brand/SafeGolfLogo";
import { SafeGolfEmbed } from "./SafeGolfEmbed";
import { SafeGolfShop } from "./SafeGolfShop";
import { ShotSimulator } from "./ShotSimulator";
import { SafeGolfNumbers } from "./TrackmanPage";
import { useClub } from "@/components/club/ClubContext";
import { FullScreen } from "@/components/ui/FullScreen";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { IconLock } from "@/components/ui/icons";
import { useSharing } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import type { ClubhouseIn } from "@/lib/domain/safegolfBridge";
import { clubhouseVisits, type ClubhouseVisit } from "@/lib/domain/shop";
import type { LatLng } from "@/lib/domain/types";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { LoadGate, useLoad } from "./parts";

const REFRESH_MS = 15_000;
const CARD = "rounded-[24px] border border-white/8 bg-sg-green-deep p-4";

/**
 * SafeGolf med anonym posisjonsdeling. Siden kjenner bare klubben, aldri hvem som bruker appen: ikke hent
 * innlogging, kontakt eller bookinger hit (lib/domain/anonymousPosition.ts). Butikken er et eget lag, som ikke får vite noe
 * om delingen.
 */
export function LiveSafeGolfPage() {
  const app = useClub().syntriq!.safegolfApp;
  return app ? (
    <Suspense>
      <Embedded key={app} app={app} />
    </Suspense>
  ) : (
    <SharingPage />
  );
}

/** Banen, og butikken eller lengdene over når de er åpnet. Banen lastes ikke på nytt, så man er på det samme hullet når butikken lukkes. */
function Embedded({ app }: { app: string }) {
  const club = useClub();
  const router = useRouter();
  const params = useSearchParams();
  // Tilbake fra Vipps eller Stripe: `?betaling=…&hull=8`.
  const [back] = useState(() => {
    const id = params.get("betaling");
    const hole = Number(params.get("hull"));
    return id ? { payment: { id, cancelled: params.get("avbrutt") === "1" }, hole: Number.isInteger(hole) && hole >= 1 && hole <= 36 ? hole : null } : null;
  });
  const [shop, setShop] = useState<{ hole: number | null; payment: { id: string; cancelled: boolean } | null } | null>(back);
  // Når man er ved klubbhuset igjen: grove klokkeslett fra SafeGolf, så butikken kan vise hva som rekker å bli klart.
  const [visits, setVisits] = useState<readonly ClubhouseVisit[]>([]);
  const open = useCallback((hole: number | null, ahead: readonly ClubhouseIn[]) => {
    setVisits(clubhouseVisits(ahead, getServices().clock.now()));
    setShop({ hole, payment: null });
  }, []);
  const [shot, setShot] = useState<{ hole: number; flag: LatLng | null } | null>(null);
  const simulate = useCallback((hole: number, flag: LatLng | null) => setShot({ hole, flag }), []);
  const [numbers, setNumbers] = useState(false);
  const openNumbers = useCallback(() => setNumbers(true), []);
  return (
    <FullScreen>
      <SafeGolfEmbed app={app} startHole={back?.hole ?? null} covered={shop !== null || shot !== null || numbers} onNumbers={openNumbers} onShop={open} onSimulate={simulate} />
      {shop && (
        <SafeGolfShop
          {...shop}
          visits={visits}
          onClose={() => {
            setShop(null);
            if (params.get("betaling")) router.replace(`/${club.slug}/safegolf`, { scroll: false });
          }}
        />
      )}
      {numbers && <SafeGolfNumbers onClose={() => setNumbers(false)} />}
      {shot && <ShotSimulator {...shot} onClose={() => setShot(null)} />}
    </FullScreen>
  );
}

/** Klubber uten banen i SafeGolf-appen ennå: bare deling og kameraene. */
function SharingPage() {
  const slug = useClub().syntriq!.slug;
  const t = useT();
  const s = t.live.safegolf;
  const state = useSharing();
  const [loaded, reload] = useLoad(slug, () => getServices().safegolf.overview(slug));
  useStatusBar("--sg-green", "light");
  useEffect(() => {
    const id = setInterval(reload, REFRESH_MS);
    return () => clearInterval(id);
  }, [reload]);

  const active = state === "on" || state === "outside" || state === "starting" || state === "error";
  return (
    <div className="min-h-dvh bg-sg-green font-sora text-sg-text" style={{ paddingBottom: "calc(130px + env(safe-area-inset-bottom))" }}>
      <header className="flex items-center justify-between px-5 py-4" style={{ paddingTop: "calc(1rem + env(safe-area-inset-top))" }}>
        <SafeGolfLogo variant="negativ" height={22} />
        <DemoBadge tone="onPhoto" />
      </header>
      <main className="mx-auto flex max-w-xl flex-col gap-3 px-4">
        <h1 className="m-0 px-1 text-[28px] leading-tight font-bold tracking-tight">{s.title}</h1>
        <p className="m-0 px-1 text-[14px] text-sg-text-muted">{s.lead}</p>

        <section className={`${CARD} flex flex-col gap-3`}>
          <p role="status" className="m-0 flex items-center gap-2.5 text-[15px] font-semibold">
            <span aria-hidden className={`h-3 w-3 flex-none rounded-full ${state === "on" ? "bg-sg-signal shadow-sg-dot" : active ? "bg-caution" : "bg-white/30"}`} />
            {s.states[state]}
          </p>
          <button
            type="button"
            onClick={() => void (active ? getServices().safegolf.stop() : getServices().safegolf.start(slug))}
            className={`min-h-[58px] rounded-full px-5 text-[16px] font-bold ${active ? "bg-white text-on-white" : "bg-sg-signal text-sg-green-deep"}`}
          >
            {active ? s.stop : s.start}
          </button>
          <p className="m-0 text-[12px] text-sg-text-muted">{s.keepOpen}</p>
        </section>

        <section className={CARD}>
          <h2 className="m-0 flex items-center gap-2 text-[17px] font-bold">
            <IconLock size={18} />
            {s.privacyTitle}
          </h2>
          <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[14px] text-sg-text-muted">
            {s.privacy.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>

        <LoadGate of={loaded} retry={reload}>
          {(o) => (
            <section className={CARD}>
              <h2 className="m-0 text-[17px] font-bold">{s.now}</h2>
              <p className="mt-2 mb-0 flex justify-between text-[14px]">
                <span className="text-sg-text-muted">{s.people}</span>
                <b className="tabular">{o?.peopleOut ?? 0}</b>
              </p>
              <h3 className="mt-3 mb-1 text-[14px] font-bold">{s.cameras}</h3>
              {!o?.cameras.length ? (
                <p className="m-0 text-[14px] text-sg-text-muted">{s.noCameras}</p>
              ) : (
                <ul className="flex flex-col gap-1.5 text-[14px]">
                  {o.cameras.map((c, i) => (
                    <li key={i} className="flex justify-between">
                      <span className="text-sg-text-muted">{c.hole === null ? c.name : fmt(s.hole, { n: c.hole })}</span>
                      <b className="font-semibold">{s.camera[c.status]}</b>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </LoadGate>
      </main>
    </div>
  );
}
