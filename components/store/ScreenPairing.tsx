"use client";
import { useState } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { PillButton } from "@/components/ui/PillButton";
import { unlockSound } from "@/lib/chime";
import { BookingRejected } from "@/lib/domain/portal";
import { useT } from "@/lib/i18n/useT";

/** Koblingen av en skjerm i klubben, med engangskoden fra kundeportalen. Brukes av bestillingsskjermen og innsjekk-skjermen. */
export function ScreenPairing({ title, text, pair, onPaired }: { title: string; text: string; pair: (code: string) => Promise<void>; onPaired: () => void }) {
  const t = useT();
  const s = t.store;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    void unlockSound();
    setBusy(true);
    setError(null);
    try {
      await pair(code);
      onPaired();
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
      setBusy(false);
    }
  }
  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-6 font-sans text-text">
      <form
        className="flex w-full max-w-[460px] flex-col gap-4 text-center"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <span className="self-center"><ClubkeyLogo variant="negativ" /></span>
        <h1 className="m-0 text-[34px] font-bold">{title}</h1>
        <p className="m-0 text-[16px] text-muted">{text}</p>
        <input
          aria-label={s.code}
          placeholder="ABCD 2345"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
          className="h-16 rounded-[18px] border border-white/16 bg-white/10 text-center text-[28px] font-bold tracking-[0.14em] text-white outline-none placeholder:text-white/30 focus:border-sg-signal"
        />
        {error && <p role="alert" className="m-0 text-[15px]">{error}</p>}
        <PillButton type="submit" variant="green" size="lg" disabled={busy || code.replace(/[^A-Z0-9]/g, "").length !== 8}>{busy ? s.pairing : s.pair}</PillButton>
      </form>
    </main>
  );
}
