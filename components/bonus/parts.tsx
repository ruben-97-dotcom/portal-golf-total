"use client";
import qrcode from "qrcode-generator";
import { useEffect, useMemo, useRef, type ComponentType, type ReactNode } from "react";
import { IconBag, IconBalls, IconBulb, IconCalendar, IconCart, IconCoach, IconFlag, IconGroup, IconPin, IconScreen } from "@/components/ui/icons";
import type { StepType } from "@/lib/domain/bonus";

export const STEP_ICON: Record<StepType, ComponentType<{ size?: number; strokeWidth?: number }>> = {
  baller: IconBalls, simulator: IconScreen, golfbil: IconCart, protime: IconCoach, kurs: IconGroup, kurs_protime: IconCoach,
  butikk: IconBag, innsjekk: IconPin, quiz: IconBulb, pakker: IconCalendar, runde: IconFlag,
};

/** Ringen med «3 av 4». */
export function BonusRing({ done, total, label, of, size = 52 }: { done: number; total: number; label: string; of: string; size?: number }) {
  const w = size * 0.1;
  const r = (size - w) / 2;
  const len = 2 * Math.PI * r;
  return (
    <span role="img" aria-label={label} className="relative grid flex-none place-items-center" style={{ width: size, height: size }}>
      <svg aria-hidden width={size} height={size} className="absolute inset-0 -rotate-90" fill="none" strokeWidth={w}>
        <circle cx={size / 2} cy={size / 2} r={r} className="stroke-white/18" />
        {done > 0 && <circle cx={size / 2} cy={size / 2} r={r} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - done / Math.max(1, total))} className="ck-ring stroke-sg-signal" />}
      </svg>
      <span aria-hidden className="flex flex-col items-center leading-none tabular">
        <b className="font-bold" style={{ fontSize: size * 0.34 }}>{done}</b>
        <span className="text-white/85" style={{ fontSize: Math.max(10, size * 0.17) }}>{of}</span>
      </span>
    </span>
  );
}

/** QR-kode som svg: mørk på hvitt med hvit kant, så alle kameraer leser den. */
export function QrCode({ text, label, className = "" }: { text: string; label: string; className?: string }) {
  const { path, n } = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let path = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
    return { path, n };
  }, [text]);
  return (
    <svg role="img" aria-label={label} viewBox={`-3 -3 ${n + 6} ${n + 6}`} shapeRendering="crispEdges" className={`block rounded-[18px] bg-white fill-on-white ${className}`}>
      <path d={path} />
    </svg>
  );
}

/** Et lag over hele siden, for skanneren og quizen. Escape lukker. */
export function Overlay({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = before);
  }, []);
  return (
    <div
      ref={box}
      role="dialog"
      aria-modal
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-bg px-4 outline-none"
      style={{ paddingTop: "calc(12px + env(safe-area-inset-top))", paddingBottom: "calc(16px + env(safe-area-inset-bottom))" }}
    >
      <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-4">{children}</div>
    </div>
  );
}
