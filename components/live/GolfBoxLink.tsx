"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconLock } from "@/components/ui/icons";
import { pillClass } from "@/components/ui/PillButton";
import { Sheet } from "@/components/ui/Sheet";
import { env } from "@/lib/config/env";
import { GOLFBOX, golfBoxTarget } from "@/lib/golfbox";
import { useT } from "@/lib/i18n/useT";

const field = "h-[52px] w-full rounded-[14px] border border-glass-border bg-glass px-3.5 text-[17px] outline-none focus:border-sg-green";

/**
 * Skjemaet sendes av telefonen rett til GolfBox. Koden her leser aldri feltene: ingen tilstand, ingen lagring og ingen kall til vår server.
 * Telefonen kan fylle ut og ta vare på passordet selv (Face ID, fingeravtrykk).
 */
export function GolfBoxForm({ sameWindow = false, onSent }: { /** Siden ligger alt i et eget vindu. */ sameWindow?: boolean; onSent?: () => void }) {
  const s = useT().live.golfbox;
  const form = useRef<HTMLFormElement>(null);
  const sent = useRef(onSent);
  useEffect(() => {
    sent.current = onSent;
  });
  useEffect(() => {
    // Når man kommer tilbake til appen, er feltene tomme og arket borte.
    const leave = () => {
      form.current?.reset();
      sent.current?.();
    };
    window.addEventListener("pagehide", leave);
    return () => window.removeEventListener("pagehide", leave);
  }, []);
  return (
    <form
      ref={form}
      method="post"
      action={GOLFBOX.login}
      rel="noopener"
      autoComplete="on"
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        const f = e.currentTarget;
        const installed = (navigator as { standalone?: boolean }).standalone === true || matchMedia("(display-mode: standalone)").matches;
        f.target = sameWindow ? "_self" : golfBoxTarget({ installed, framed: window.top !== window });
        if (f.target === "_blank")
          setTimeout(() => {
            f.reset();
            onSent?.();
          }, 600);
      }}
    >
      <input type="hidden" name="loginform.submitted" value="true" />
      <input type="hidden" name="command" value="login" />
      <input type="hidden" name="redirect" value={GOLFBOX.start} />
      <label className="flex flex-col gap-1.5 text-[14px] font-semibold">
        {s.user}
        <input name="loginform.username" type="text" required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={field} />
      </label>
      <label className="flex flex-col gap-1.5 text-[14px] font-semibold">
        {s.pass}
        <input name="loginform.password" type="password" required autoComplete="current-password" className={field} />
      </label>
      <button type="submit" className={pillClass("green", "lg", "mt-1 w-full")}>
        {s.submit}
      </button>
      <a href={GOLFBOX.forgot} target="_blank" rel="noopener noreferrer" className="grid min-h-11 place-items-center text-[15px] font-semibold underline underline-offset-4">
        {s.forgot}
      </a>
      <p className="m-0 flex gap-2 rounded-[18px] bg-sg-paper-sunk p-4 text-[14px] leading-snug">
        <IconLock size={18} className="mt-px flex-none" />
        {s.privacy}
      </p>
    </form>
  );
}

/** «Spill på banen»: innloggingen i et ark over Book. I iPhone- og Android-appen vises den i telefonens nettleservindu, for der kan skjemaet sendes videre. */
export function GolfBoxLink({ className, children }: { className?: string; children: ReactNode }) {
  const s = useT().live.golfbox;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className={`w-full text-left ${className}`}
        onClick={() => {
          const native = (window as { Capacitor?: { isNativePlatform?(): boolean } }).Capacitor?.isNativePlatform?.();
          if (native) void import("@capacitor/browser").then(({ Browser }) => Browser.open({ url: `${env.apiBase || "https://www.clubkey.no"}/golfbox` }));
          else setOpen(true);
        }}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50" style={{ "--top": "env(safe-area-inset-top)", "--bottom": "env(safe-area-inset-bottom)" } as CSSProperties}>
            <Sheet title={s.title} lead={s.lead} page="login" onClose={() => setOpen(false)} className="sg-paper font-sora">
              <GolfBoxForm onSent={() => setOpen(false)} />
            </Sheet>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Den samme innloggingen som egen side, for nettleservinduet i iPhone- og Android-appen. */
export function GolfBoxPage() {
  const s = useT().live.golfbox;
  return (
    <main className="sg-paper min-h-dvh px-5 font-sora" style={{ paddingTop: "calc(28px + env(safe-area-inset-top))" }}>
      <div className="mx-auto max-w-xl">
        <h1 className="m-0 text-[26px] leading-tight font-bold tracking-tight">{s.title}</h1>
        <p className="mt-1 mb-6 text-[15px] text-muted">{s.lead}</p>
        <GolfBoxForm sameWindow />
      </div>
    </main>
  );
}
