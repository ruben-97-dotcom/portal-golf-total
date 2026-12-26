"use client";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { needsRunway, RUNWAY_PX, UNDER_PX } from "@/lib/runway";

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * En side med et bilde, kart eller 3D i hele skjermen, også bak klokka på iPhone.
 *
 * I en fane i Safari er feltet bak klokka bare gjennomsiktig når INGENTING med `position: fixed` eller `sticky` ligger øverst i full bredde:
 * da blir det en ensfarget stripe (hvit om laget er uten farge). Siden ligger derfor i vanlig flyt og er litt høyere enn skjermen, og er rullet
 * så mye ned at toppen av bildet havner bak klokka. Rulles den for hånd, går den tilbake. Dokumentet må kunne rulle: med `overflow: hidden` på
 * html eller body kan Safari 26 slutte å vise siden bak klokka. Ikke legg noe `fixed` øverst inne i den: bruk `absolute`.
 *
 * Knappene øverst legges under klokka med `var(--top)`, aldri `env(safe-area-inset-top)`, som er 0 i en fane.
 * Siden går også ned bak knappene til Safari, og det som skal kunne leses og trykkes på nederst, legges over dem med `var(--bottom)`.
 */
export function FullScreen({ as: Tag = "div", className = "", children }: { as?: "div" | "main"; className?: string; children: ReactNode }) {
  const probe = useRef<HTMLDivElement>(null);
  // Før vi vet hvor siden vises, ligger den i vanlig flyt, så Safari aldri rekker å se et fast lag øverst.
  const [mode, setMode] = useState<"flow" | "runway" | "fixed">("flow");

  useBeforePaint(() => {
    const { standalone } = navigator as { standalone?: unknown };
    setMode(needsRunway({ standalone, framed: window.top !== window, inset: probe.current?.offsetHeight ?? 0 }) ? "runway" : "fixed");
  }, []);

  useBeforePaint(() => {
    if (mode !== "runway") return;
    const root = document.documentElement;
    const before = root.style.overscrollBehavior;
    root.style.overscrollBehavior = "none";
    // Ruteren, tastaturet og en ny retning på telefonen kan flytte siden. Den skal alltid tilbake.
    const hold = () => {
      if (document.activeElement instanceof HTMLInputElement) return;
      if (Math.abs(window.scrollY - RUNWAY_PX) > 0.5) window.scrollTo({ top: RUNWAY_PX, behavior: "instant" });
    };
    hold();
    const frame = requestAnimationFrame(hold);
    const later = setTimeout(hold, 300);
    const events = ["scroll", "resize", "pageshow", "focusout", "touchend"] as const;
    const next = () => requestAnimationFrame(hold);
    for (const e of events) window.addEventListener(e, next, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(later);
      for (const e of events) window.removeEventListener(e, next);
      root.style.overscrollBehavior = before;
      window.scrollTo({ top: 0, behavior: "instant" });
    };
  }, [mode]);

  const runway = mode === "runway";
  return (
    <div className={mode === "fixed" ? "fixed inset-0" : "relative w-full"} style={mode === "fixed" ? undefined : { height: runway ? `calc(100lvh + ${RUNWAY_PX + UNDER_PX}px)` : "100dvh" }}>
      <div ref={probe} aria-hidden className="invisible absolute" style={{ height: "env(safe-area-inset-top)" }} />
      <Tag
        className={`absolute inset-x-0 top-0 overflow-hidden ${runway ? "touch-none" : ""} ${className}`}
        style={
          {
            height: "100%",
            "--top": runway ? `${RUNWAY_PX}px` : "env(safe-area-inset-top)",
            // 100dvh følger knappene til Safari når de blir mindre eller større.
            "--bottom": runway ? `calc(100lvh - 100dvh + ${UNDER_PX}px)` : "env(safe-area-inset-bottom)",
          } as CSSProperties
        }
      >
        {children}
      </Tag>
    </div>
  );
}
