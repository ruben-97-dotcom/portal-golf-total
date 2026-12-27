"use client";
import { useCallback, useEffect, useState } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { ScreenPairing } from "@/components/store/ScreenPairing";
import { checkInLink, CODE_LIVES_MS, type CheckInScreen } from "@/lib/domain/bonus";
import { useHydrated } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { QrCode } from "./parts";

/** Skjermen i klubbhuset: medlemmene skanner koden for å sjekke inn. Den byttes hvert halve minutt, så et bilde av den er lite verdt. */
export function CheckInScreenPage() {
  const s = useT().checkIn;
  const hydrated = useHydrated();
  const [paired, setPaired] = useState<boolean>();
  useEffect(() => setPaired(getServices().checkInScreen.paired()), []);
  const off = useCallback(() => setPaired(false), []);
  if (!hydrated || paired === undefined) return <div className="min-h-dvh bg-bg" />;
  return paired ? <Screen onUnpaired={off} /> : <ScreenPairing title={s.pairTitle} text={s.pairText} pair={(code) => getServices().checkInScreen.pair(code)} onPaired={() => setPaired(true)} />;
}

function Screen({ onUnpaired }: { onUnpaired: () => void }) {
  const t = useT();
  const s = t.checkIn;
  const [screen, setScreen] = useState<CheckInScreen>();
  const [offline, setOffline] = useState(false);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    let on = true;
    let timer: ReturnType<typeof setTimeout>;
    let last = 0;
    const loop = async () => {
      let wait = 5_000;
      try {
        const got = await getServices().checkInScreen.load();
        if (!on) return;
        if (!got) return onUnpaired();
        last = performance.now();
        setScreen(got);
        setLeft(got.seconds);
        setOffline(false);
        wait = got.seconds * 1000 + 300;
      } catch {
        if (!on) return;
        // En kode som er for gammel, skal ikke stå der.
        if (performance.now() - last > CODE_LIVES_MS) setOffline(true);
      }
      timer = setTimeout(loop, wait);
    };
    void loop();
    const tick = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    const lock = () => {
      if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").catch(() => {});
    };
    lock();
    document.addEventListener("visibilitychange", lock);
    return () => {
      on = false;
      clearTimeout(timer);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", lock);
    };
  }, [onUnpaired]);

  const club = screen && getServices().clubs.list().find((c) => c.syntriq?.slug === screen.slug);
  return (
    <main className="flex min-h-dvh flex-col gap-6 bg-bg p-[clamp(20px,4vmin,56px)] font-sans text-text">
      <header className="flex items-center justify-between gap-4">
        <ClubkeyLogo variant="negativ" />
        {screen && <span className="text-[clamp(16px,2.4vmin,28px)] text-muted">{screen.club}</span>}
      </header>
      <div className="grid flex-1 place-items-center">
        <div className="flex flex-col items-center gap-[clamp(24px,6vmin,80px)] landscape:flex-row">
          <div className="flex flex-col items-center gap-3">
            {offline || !screen ? (
              <div role="status" className="glass grid aspect-square w-[min(80vw,56vh)] place-items-center rounded-[28px] p-8 text-center text-[clamp(16px,2.6vmin,28px)] text-muted">{offline ? s.offline : ""}</div>
            ) : club ? (
              <>
                <QrCode text={checkInLink(window.location.origin, club.slug, screen.code)} label={s.qr} className="w-[min(80vw,56vh)] !rounded-[28px]" />
                <span className="text-[clamp(13px,2vmin,20px)] text-muted tabular">{fmt(s.next, { n: left })}</span>
              </>
            ) : (
              <p className="glass m-0 rounded-[28px] p-8 text-[20px]">{s.unknown}</p>
            )}
          </div>
          <div className="flex max-w-[680px] flex-col gap-[clamp(14px,3vmin,32px)]">
            <div>
              <p className="m-0 text-[clamp(18px,3.2vmin,36px)] text-muted">{s.welcome}</p>
              <h1 className="m-0 text-[clamp(34px,7vmin,84px)] leading-[1.02] font-bold tracking-tight">{s.how}</h1>
            </div>
            <ol className="flex flex-col gap-[clamp(10px,2vmin,22px)]">
              {s.steps.map((x, i) => (
                <li key={x} className="flex items-center gap-4 text-[clamp(17px,3vmin,32px)] leading-snug">
                  <span aria-hidden className="grid h-[1.9em] w-[1.9em] flex-none place-items-center rounded-full bg-sg-signal font-bold text-sg-green-deep">{i + 1}</span>
                  {x}
                </li>
              ))}
            </ol>
            <p className="m-0 text-[clamp(14px,2.2vmin,24px)] text-muted">{s.camera}</p>
          </div>
        </div>
      </div>
    </main>
  );
}
