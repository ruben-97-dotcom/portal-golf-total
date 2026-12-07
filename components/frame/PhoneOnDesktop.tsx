"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PhoneFrame, useFrameScale, useFrameStatusBar } from "@/components/demo/PhoneFrame";
import { useT } from "@/lib/i18n/useT";
import { framesPath, PHONE_FRAME_ATTR, PHONE_FRAME_QUERY } from "@/lib/phoneFrame";

/**
 * Appen er laget for mobilen. På en PC vises den derfor på en telefon midt på skjermen: den ekte appen i en
 * iframe på 390 punkter, med statuslinje og hjemlinje. Adressen i nettleseren følger siden i telefonen, så
 * oppfrisking, tilbake-knappen og lenker man deler, virker som før. Telefoner, nettbrett og Capacitor-appen
 * får appen direkte (lib/phoneFrame.ts).
 */
export function PhoneOnDesktop({ children }: { children: ReactNode }) {
  const [framed, setFramed] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (window.self !== window.top || "Capacitor" in window || !framesPath(location.pathname)) {
      delete root.dataset[PHONE_FRAME_ATTR];
      return;
    }
    const mq = window.matchMedia(PHONE_FRAME_QUERY);
    const sync = () => {
      if (mq.matches) root.dataset[PHONE_FRAME_ATTR] = "";
      else delete root.dataset[PHONE_FRAME_ATTR];
      setFramed(mq.matches);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Skjules av CSS til vi vet (html[data-phone-frame]), så siden ikke blinker i full bredde.
  if (!framed) return <div className="ck-page">{children}</div>;
  return <DesktopStage />;
}

function DesktopStage() {
  const t = useT();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const scale = useFrameScale(48);
  const { statusBar, dark } = useFrameStatusBar(frameRef);
  // Adressen telefonen starter på, lest én gang: siden etterpå bor i iframen.
  const [src] = useState(() => location.pathname + location.search + location.hash);

  // Adressen og fanetittelen følger siden i telefonen (samme opphav, så vi kan lese den).
  useEffect(() => {
    const id = setInterval(() => {
      try {
        const win = frameRef.current?.contentWindow;
        if (!win?.document) return;
        const path = win.location.pathname + win.location.search + win.location.hash;
        if (win.location.href !== "about:blank" && path !== location.pathname + location.search + location.hash) {
          history.replaceState(history.state, "", path);
        }
        if (win.document.title && win.document.title !== document.title) document.title = win.document.title;
      } catch {
        // Telefonen laster akkurat nå.
      }
    }, 250);
    return () => clearInterval(id);
  }, []);

  return (
    <div
      className="flex min-h-dvh items-center justify-center p-6"
      style={{ background: "radial-gradient(90% 70% at 50% 35%, #15291f 0%, transparent 70%), var(--demo-stage)" }}
    >
      <PhoneFrame ref={frameRef} src={src} title={t.frame.title} scale={scale} statusBar={statusBar} dark={dark} />
    </div>
  );
}
