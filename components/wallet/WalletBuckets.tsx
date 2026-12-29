"use client";
import { useEffect, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillButton } from "@/components/ui/PillButton";
import { bucketsOf, type BucketCode, type Buckets, type Wallet } from "@/lib/domain/wallet";
import { BookingRejected } from "@/lib/domain/portal";
import { formatLongDate, formatTime } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { bucketsText } from "./WalletCard";
import { Lots } from "./Lots";

/** Bøttene man har til gode, og koden når man henter en. Brukes i lommeboka og på ballsiden. */
export function WalletBuckets({ wallet: w, details = false }: { wallet: Wallet; /** Vis hvor bøttene kommer fra og når de går ut. */ details?: boolean }) {
  const slug = useClub().syntriq!.slug;
  const s = useT().live.lommebok;
  // En bonusbøtte har koden sin fra før, og står ikke i `codes`. `left`: hvor mange man hadde da koden ble hentet.
  const [got, setGot] = useState<(BucketCode & { left: number }) | null>(null);
  const buckets = bucketsOf(w);
  const stillGot = got && !w.codes.some((c) => c.code === got.code) && (buckets.find((b) => b.productId === got.productId)?.left ?? 0) >= got.left ? got : null;
  const codes = stillGot ? [stillGot, ...w.codes] : w.codes;
  const waiting = codes.length > 0;
  // Når maskinen har tatt koden, skal den bort av seg selv.
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void getServices().wallet.load(slug, true), 15_000);
    return () => clearInterval(timer);
  }, [waiting, slug]);
  return (
    <>
      {codes.map((c) => <Code key={c.code} of={c} bought={w.codes.includes(c)} />)}
      {buckets.map((b) => <Bucket key={b.productId} of={b} machine={w.machine} details={details} open={codes.some((c) => c.productId === b.productId)} onGot={(c) => setGot({ ...c, left: b.left })} />)}
      {buckets.length > 0 && !w.machine && <p className="m-0 px-1 text-[13px] text-muted">{s.noMachine}</p>}
    </>
  );
}

function Code({ of: c, bought }: { of: BucketCode; bought: boolean }) {
  const s = useT().live.lommebok;
  return (
    <div role="status" className="flex flex-col items-center gap-1 rounded-[22px] bg-sg-signal p-4 text-center text-sg-green-deep">
      <span className="text-[13px] font-bold">{s.code}</span>
      <span className="text-[44px] leading-none font-bold tracking-[0.14em] tabular">{c.code}</span>
      <span className="text-[14px] font-semibold">{[c.bucketName, c.balls > 0 && fmt(s.balls, { n: c.balls })].filter(Boolean).join(" · ")}</span>
      <span className="text-[13px]">{fmt(s.codeUntil, { date: formatLongDate(c.expiresAt), time: formatTime(c.expiresAt) })}{bought ? ` ${s.codeBack}` : ""}</span>
    </div>
  );
}

function Bucket({ of: b, machine, details, open, onGot }: { of: Buckets; machine: boolean; details: boolean; /** Koden til en slik bøtte står på skjermen. */ open: boolean; onGot: (c: BucketCode) => void }) {
  const slug = useClub().syntriq!.slug;
  const t = useT();
  const s = t.live.lommebok;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function fetchOne() {
    setBusy(true);
    setError(null);
    try {
      onGot(await getServices().wallet.bucket(slug, b.productId));
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
    } finally {
      setBusy(false);
    }
  }
  return (
    <GlassCard as="article" className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <b className="text-[17px] leading-tight font-semibold">{details ? b.name : fmt(s.have, { n: bucketsText(b.left, t) })}</b>
          <span className="text-[13px] text-muted">{[details ? bucketsText(b.left, t) : b.name, b.balls > 0 && fmt(s.balls, { n: b.balls })].filter(Boolean).join(" · ")}</span>
        </span>
        {machine && !open && b.productId && <PillButton variant="green" disabled={busy} aria-label={fmt(s.fetchName, { name: b.name })} onClick={fetchOne}>{busy ? s.fetching : s.fetch}</PillButton>}
      </div>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      {details && <Lots items={b.items} />}
    </GlassCard>
  );
}
