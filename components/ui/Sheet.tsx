"use client";
import { createContext, useContext, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { dragCloses } from "@/lib/dragDown";
import { useT } from "@/lib/i18n/useT";
import { IconChevronLeft, IconClose } from "./icons";

const CLOSE_MS = 220;
const Footer = createContext<HTMLElement | null | undefined>(undefined);

/** Plassen nederst i arket for `StickyActionBar`. `undefined` utenfor et ark, `null` før arket er tegnet. */
export const useSheetFooter = () => useContext(Footer);

/**
 * Et ark over en side i `FullScreen` (samme oppførsel som arkene i SafeGolf): det lukkes med krysset øverst til høyre, ved å dra toppen ned,
 * ved å trykke utenfor eller med Escape. Ligger `absolute` i siden og ikke `fixed`, så bildet fortsatt synes bak klokka på iPhone.
 */
export function Sheet({ title, lead, onBack, backLabel, onClose, page, className = "", children }: { title: string; lead?: string; /** Et steg tilbake inne i arket. */ onBack?: () => void; backLabel?: string; onClose: () => void; /** Ny verdi: innholdet er byttet, og vises fra toppen. */ page: string; className?: string; children: ReactNode }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; at: number; speed: number; active: boolean } | null>(null);
  const dragged = useRef(false);
  const closing = useRef(false);
  const [footer, setFooter] = useState<HTMLElement | null>(null);

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    scroller.current?.scrollTo(0, 0);
  }, [page]);

  const move = (to: string, ease: boolean) => {
    const s = box.current?.style;
    if (!s) return;
    s.animation = "none";
    s.transition = ease ? `transform ${CLOSE_MS}ms ease-out` : "none";
    s.transform = to;
  };
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    move("translateY(100%)", true);
    setTimeout(onClose, CLOSE_MS);
  };
  const down = (e: PointerEvent) => {
    dragged.current = false;
    if (e.isPrimary && e.button === 0) drag.current = { y: e.clientY, dy: 0, at: e.timeStamp, speed: 0, active: false };
  };
  const pull = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !e.isPrimary || closing.current) return;
    const dy = Math.max(0, e.clientY - d.y);
    // Et vanlig trykk på en knapp i hodet beveger seg litt. Først etter det er det et drag.
    if (!d.active && dy < 6) return;
    if (!d.active) e.currentTarget.setPointerCapture(e.pointerId);
    const ms = e.timeStamp - d.at;
    drag.current = { y: d.y, dy, at: e.timeStamp, speed: ms > 0 ? (dy - d.dy) / ms : d.speed, active: true };
    dragged.current = true;
    move(`translateY(${dy}px)`, false);
  };
  const release = (cancelled: boolean) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active || closing.current) return;
    if (!cancelled && dragCloses(d.dy, d.speed)) close();
    else move("", true);
  };

  return (
    <div className="absolute inset-0 z-30">
      <div aria-hidden onClick={close} className="ck-sheet-back absolute inset-0 bg-sheet-back" />
      <div
        ref={box}
        role="dialog"
        aria-modal
        aria-labelledby="sheet-title"
        tabIndex={-1}
        // Betalingen til Stripe ligger utenfor arket, men sender tastetrykkene sine hit.
        onKeyDown={(e) => e.key === "Escape" && e.currentTarget.contains(e.target as Node) && (onBack ?? close)()}
        className={`ck-sheet absolute inset-x-0 bottom-0 mx-auto flex max-w-xl flex-col overflow-hidden rounded-t-[26px] ${className}`}
        style={{ outline: "none", top: "calc(var(--top) + 18px)" }}
      >
        <header
          onPointerDown={down}
          onPointerMove={pull}
          onPointerUp={() => release(false)}
          onPointerCancel={() => release(true)}
          onClickCapture={(e) => {
            if (!dragged.current) return;
            dragged.current = false;
            e.preventDefault();
            e.stopPropagation();
          }}
          className="flex-none cursor-grab touch-none px-4 pt-[9px] pb-2.5 select-none"
        >
          <span aria-hidden className="mx-auto mb-1 block h-[5px] w-11 rounded-full bg-sheet-grip" />
          <div className="flex items-center gap-2">
            {onBack && (
              <button type="button" onClick={onBack} aria-label={backLabel} className="grid h-11 w-11 flex-none place-items-center rounded-full bg-glass-soft">
                <IconChevronLeft size={20} strokeWidth={2.2} />
              </button>
            )}
            <div className="min-w-0 flex-1 pl-1">
              <h1 id="sheet-title" className="m-0 text-[21px] leading-tight font-bold tracking-tight">{title}</h1>
              {lead && <p className="m-0 mt-0.5 text-[13px] leading-snug text-muted">{lead}</p>}
            </div>
            <button type="button" onClick={close} aria-label={t.common.close} className="grid h-11 w-11 flex-none place-items-center self-start rounded-full bg-glass-soft">
              <IconClose size={20} />
            </button>
          </div>
        </header>
        <Footer value={footer}>
          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1">
            <main className="flex flex-col gap-3" style={{ paddingBottom: "calc(var(--bottom) + 28px)" }}>{children}</main>
          </div>
        </Footer>
        <div ref={setFooter} className="flex-none" />
      </div>
    </div>
  );
}
