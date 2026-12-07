"use client";
import { forwardRef, useEffect, useState, type ReactNode, type RefObject } from "react";

/** iPhone-skjermen i punkter. Appen tegnes i nøyaktig denne bredden (som i SafeGolf-demoen). */
export const SCREEN_W = 390;
export const SCREEN_H = 844;
const STATUS_H = 48;
const HOME_H = 22;

const clockFormat = new Intl.DateTimeFormat("nb-NO", { hour: "2-digit", minute: "2-digit" });

interface Props {
  src: string | undefined;
  title: string;
  scale: number;
  /** Fargen på statuslinja (flaten øverst i appen) og om teksten der skal være lys. */
  statusBar: { color: string; light: boolean };
  dark: boolean;
  /** Appen tegnet direkte i rammen (den statiske demosiden) i stedet for i en iframe. */
  children?: ReactNode;
}

/** iPhone-ramme med appen i en iframe. Det er den ekte appen – klikk i skjermen, og appen svarer. */
export const PhoneFrame = forwardRef<HTMLIFrameElement, Props>(function PhoneFrame({ src, title, scale, statusBar, dark, children }, ref) {
  const [clock, setClock] = useState<string | null>(null);
  useEffect(() => {
    // Ekte klokkeslett på telefonens statuslinje, som en del av rammen (ikke appens logikk).
    const tick = () => setClock(clockFormat.format(new Date()));
    tick();
    const id = setInterval(tick, 20_000);
    return () => clearInterval(id);
  }, []);

  const ink = statusBar.light ? "#ffffff" : "var(--ck-ink)";
  return (
    <div style={{ width: (SCREEN_W + 26) * scale, height: (SCREEN_H + 26) * scale }}>
      <div style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <div
          className="rounded-[58px] p-[13px]"
          style={{
            width: SCREEN_W + 26,
            height: SCREEN_H + 26,
            background: "linear-gradient(150deg,#5c6360 0%,#23292a 28%,#171b1c 62%,#4a514e 100%)",
            boxShadow: "0 2px 0 rgba(255,255,255,.16) inset, 0 42px 90px rgba(0,0,0,.55), 0 8px 22px rgba(0,0,0,.45)",
          }}
        >
          <div
            className="relative overflow-hidden rounded-[46px]"
            style={{ width: SCREEN_W, height: SCREEN_H, background: "var(--ck-surface)" }}
          >
            <div
              className="relative z-[2] flex items-center justify-between px-[30px] pt-1.5 transition-colors"
              style={{ height: STATUS_H, background: statusBar.color, color: ink }}
            >
              <span className="text-[15px] font-semibold tabular" suppressHydrationWarning>
                {clock ?? ""}
              </span>
              <span className="flex items-center gap-1.5" aria-hidden>
                <svg width="18" height="12" viewBox="0 0 18 12">
                  {[0, 1, 2, 3].map((i) => (
                    <rect key={i} x={i * 4.6} y={9 - i * 2.6} width="3" height={3 + i * 2.6} rx="1" fill="currentColor" />
                  ))}
                </svg>
                <svg width="16" height="12" viewBox="0 0 16 12" fill="none">
                  <path d="M1 4.4a10.5 10.5 0 0 1 14 0M3.6 7.2a6.7 6.7 0 0 1 8.8 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <circle cx="8" cy="10" r="1.2" fill="currentColor" />
                </svg>
                <svg width="26" height="12" viewBox="0 0 26 12" fill="none">
                  <rect x="0.5" y="0.5" width="22" height="11" rx="3.5" stroke="currentColor" opacity=".45" />
                  <rect x="2" y="2" width="17" height="8" rx="2" fill="currentColor" />
                  <path d="M24 4v4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity=".45" />
                </svg>
              </span>
            </div>
            <span className="absolute top-[11px] left-1/2 z-[3] h-[33px] w-[112px] -translate-x-1/2 rounded-full bg-[#06090a]" aria-hidden />
            {children ? (
              // transform gjør denne boksen til «vinduet» for fixed-elementer (bunnmenyen) i appen.
              <div className="ck-phone relative" style={{ width: SCREEN_W, height: SCREEN_H - STATUS_H - HOME_H, transform: "translateZ(0)" }}>
                <div className="ck-phone-scroll h-full overflow-y-auto overscroll-contain">{children}</div>
              </div>
            ) : (
              <iframe
                ref={ref}
                src={src}
                title={title}
                className="block border-0 bg-transparent"
                width={SCREEN_W}
                height={SCREEN_H - STATUS_H - HOME_H}
              />
            )}
            <span
              className="absolute bottom-2 left-1/2 h-[5px] w-[140px] -translate-x-1/2 rounded-full"
              style={{ background: dark ? "rgba(243,242,238,.4)" : "rgba(21,23,26,.32)" }}
              aria-hidden
            />
          </div>
        </div>
      </div>
    </div>
  );
});

/**
 * Statuslinja i rammen følger flaten øverst i appen (useStatusBar setter data-statusbar på <html>). Appen i
 * iframen har samme opphav, så vi kan lese den. Uten iframe (den statiske demosiden) leses vårt eget dokument.
 */
export function useFrameStatusBar(frameRef: RefObject<HTMLIFrameElement | null>, inline = false) {
  const [statusBar, setStatusBar] = useState({ color: "var(--ck-surface)", light: false });
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const id = setInterval(() => {
      try {
        const root = inline ? document.documentElement : frameRef.current?.contentDocument?.documentElement;
        if (!root) return;
        const isDark = root.dataset.theme === "dark";
        setDark(isDark);
        const color = root.dataset.statusbar ?? "var(--ck-surface)";
        const light = root.dataset.statusbar ? root.dataset.statusbarInk === "light" : isDark;
        setStatusBar((prev) => (prev.color === color && prev.light === light ? prev : { color, light }));
      } catch {
        // Rammen laster akkurat nå.
      }
    }, 300);
    return () => clearInterval(id);
  }, [frameRef, inline]);
  return { statusBar, dark };
}

/** Skalaen som får telefonen til å passe i vinduet uten at man må rulle (aldri større enn 1:1). */
export function useFrameScale(margin = 64, maxWidth = 560) {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const measure = () => {
      const h = window.innerHeight - margin;
      const w = Math.min(window.innerWidth - 32, maxWidth);
      setScale(Math.min(1, h / (SCREEN_H + 26), w / (SCREEN_W + 26)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [margin, maxWidth]);
  return scale;
}
