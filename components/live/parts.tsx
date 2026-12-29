"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useClub } from "@/components/club/ClubContext";
import { ProfileButton } from "@/components/club/ProfileButton";
import { Screen } from "@/components/club/Screen";
import { BackButton } from "@/components/ui/BackButton";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCheck } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StickyActionBar } from "@/components/ui/StickyActionBar";
import { BookingRejected, canCancel, contactProblem, type Contact, type PortalBooking, type PaymentMode } from "@/lib/domain/portal";
import type { EpochMs } from "@/lib/domain/types";
import type { ShopOrderInfo } from "@/lib/domain/shop";
import { formatDate, formatPrice, formatTime } from "@/lib/format";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { leaveTo } from "@/lib/leave";
import { getServices } from "@/lib/services";
import type { EmbeddedPayment, PaymentStart } from "@/lib/services/types";
import { WalletPayButton } from "@/components/wallet/WalletPay";
import { StripeSheet } from "./StripeSheet";

/** Felles byggeklosser for sidene som går mot Syntriq-portalen (components/live/). */

export type Loaded<T> = { state: "loading" } | { state: "error" } | { state: "ready"; data: T };

/** Henter når siden vises og når `key` endres. Et gammelt svar kan aldri overskrive et nyere. */
export function useLoad<T>(key: string, load: () => Promise<T>): [Loaded<T>, () => void] {
  const [result, setResult] = useState<{ key: string; value: Loaded<T> }>({ key, value: { state: "loading" } });
  const run = useRef(0);
  const fn = useRef(load);
  useEffect(() => {
    fn.current = load;
  });
  const reload = useCallback(() => {
    const id = ++run.current;
    fn.current().then(
      (data) => id === run.current && setResult({ key, value: { state: "ready", data } }),
      () => id === run.current && setResult({ key, value: { state: "error" } }),
    );
  }, [key]);
  useEffect(() => {
    reload();
    return () => void run.current++;
  }, [reload]);
  return [result.key === key ? result.value : { state: "loading" }, reload];
}

export function LoadGate<T>({ of, retry, children }: { of: Loaded<T>; retry: () => void; children: (data: T) => ReactNode }) {
  const t = useT();
  if (of.state === "ready") return children(of.data);
  if (of.state === "loading") return <div className="glass h-[180px] animate-pulse rounded-[22px]" aria-busy aria-label={t.live.loading} />;
  return (
    <GlassCard className="flex flex-col items-start gap-3 p-4">
      <p role="alert" className="m-0 text-[14px]">{t.live.offline}</p>
      <PillButton size="sm" onClick={retry}>{t.live.retry}</PillButton>
    </GlassCard>
  );
}

export function LivePage({ title, lead, back, bottom = "sticky", profile = false, children }: { title: string; lead: string; back: string; bottom?: "nav" | "sticky"; /** Meg øverst til høyre, på sidene i bunnmenyen. */ profile?: boolean; children: ReactNode }) {
  useStatusBar("--ck-bg", "light");
  return (
    <Screen bottom={bottom}>
      <div className="flex items-center justify-between px-4" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
        <BackButton href={back} />
        <div className="flex items-center gap-2">
          <DemoBadge tone="onPhoto" />
          {profile && <ProfileButton />}
        </div>
      </div>
      <header className="mt-3 px-[18px]">
        <h1 className="m-0 text-[38px] leading-none font-bold headline">{title}</h1>
        <p className="mt-1 text-[14px] text-muted">{lead}</p>
      </header>
      <main className="mt-5 flex flex-col gap-3 px-4">{children}</main>
    </Screen>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="glass m-0 rounded-[18px] px-4 py-3 text-[14px] text-muted">{children}</p>;
}

/** Navn, mobil og e-post. Lagres på telefonen først når en booking er gjort. */
export function ContactFields({ value, onChange, title, note }: { value: Contact; onChange: (c: Contact) => void; title?: string; note?: string }) {
  const t = useT();
  const field = (k: keyof Contact, type: string, autoComplete: string) => (
    <label className="flex flex-col gap-1 text-[13px] text-muted">
      {t.live[k]}
      <input
        type={type}
        name={k}
        autoComplete={autoComplete}
        value={value[k]}
        onChange={(e) => onChange({ ...value, [k]: e.target.value })}
        className="h-12 rounded-[14px] border border-white/16 bg-white/10 px-3.5 text-[16px] text-white outline-none focus:border-sg-signal"
      />
    </label>
  );
  return (
    <>
      <SectionHeader title={title ?? t.live.contact} className="mt-1" />
      <GlassCard className="flex flex-col gap-3 p-4">
        {field("name", "text", "name")}
        {field("phone", "tel", "tel")}
        {field("email", "email", "email")}
        <p className="m-0 text-[12px] text-muted">{note ?? t.live.contactNote}</p>
      </GlassCard>
    </>
  );
}

/**
 * Selve bestillingen: kontaktfeltene, sending og feil. `submit` får kontakten og gir kvitteringen.
 * Kom ikke svaret frem, vet vi ikke om bookingen ble gjort, så vi prøver aldri på nytt av oss selv.
 */
export function useOrder(onRejected: () => void) {
  const t = useT();
  const [contact, setContact] = useState<Contact>({ name: "", phone: "", email: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<PortalBooking | null>(null);
  useEffect(() => setContact(getServices().portal.contact()), []);

  async function submit(send: (c: Contact) => Promise<PortalBooking>, needsContact = true) {
    const problem = needsContact ? contactProblem(contact) : null;
    if (problem) return setError(t.live.problem[problem]);
    setBusy(true);
    setError(null);
    try {
      setReceipt(await send({ name: contact.name.trim(), phone: contact.phone.trim(), email: contact.email.trim() }));
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
      onRejected();
    } finally {
      setBusy(false);
    }
  }
  const editContact = (c: Contact) => {
    setContact(c);
    setError(null);
  };
  return { contact, setContact: editContact, error, busy, receipt, submit };
}

export function OrderBar({ summary, sub, label, disabled, busy, error, onClick }: { summary: string; sub: string; label: string; disabled: boolean; busy: boolean; error: string | null; onClick: () => void }) {
  const t = useT();
  return (
    <>
      {error && <p role="alert" className="m-0 rounded-[18px] border border-warn/55 bg-white/10 px-4 py-3 text-[14px]">{error}</p>}
      <StickyActionBar
        summary={
          <>
            <b className="truncate text-[16px] font-semibold">{summary}</b>
            <span className="truncate text-[12px] text-muted">{sub}</span>
          </>
        }
        action={
          <PillButton variant="green" size="lg" disabled={disabled || busy} onClick={onClick}>
            {busy ? t.live.sending : label}
          </PillButton>
        }
      />
    </>
  );
}

/** Hvordan klubben tar betalt. undefined til svaret er her. */
export function usePaymentMode(): PaymentMode | undefined {
  const slug = useClub().syntriq!.slug;
  const [mode, setMode] = useState<PaymentMode>();
  useEffect(() => {
    let on = true;
    getServices().portal.paymentMode(slug).then((m) => on && setMode(m), () => on && setMode("club"));
    return () => {
      on = false;
    };
  }, [slug]);
  return mode;
}

export interface PayFlow {
  /** Betalingen er laget, og kunden sendes til den. */
  started?: (id: string) => void;
  /** Betalingen er sendt, eller kunden betaler i nettleseren: vis svaret. Uten den åpnes siden for betaling. */
  settled?: (id: string) => void;
  /** Kunden lukket betalingen i appen uten å betale. */
  closed?: () => void;
}

/**
 * Start en betaling og gå til Stripe. Når serveren gir en betaling som skal vises i appen, er `sheet` arket den vises i. I mobilappen åpnes Stripe i nettleseren, så appen går selv til siden som
 * venter på svaret. `start` får stien Stripe skal sende folk tilbake til.
 */
export function usePay(flow: PayFlow = {}) {
  const club = useClub();
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inside, setInside] = useState<{ id: string; payment: EmbeddedPayment } | null>(null);
  const settled = flow.settled ?? ((id: string) => router.push(`/${club.slug}/betaling?id=${id}`));
  async function pay(start: (returnPath: string) => Promise<PaymentStart>) {
    const back = `/${club.slug}/betaling`;
    setBusy(true);
    setError(null);
    try {
      const { id, url, embedded } = await start(back);
      flow.started?.(id);
      if (embedded) {
        setInside({ id, payment: embedded });
        return setBusy(false);
      }
      if (url) leaveTo(url);
      if (!url || "Capacitor" in window) settled(id);
      // Kommer man tilbake med tilbakeknappen, skal knappen virke igjen.
      setTimeout(() => setBusy(false), 4000);
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : t.live.offline);
      setBusy(false);
    }
  }
  const sheet = inside && (
    <StripeSheet
      slug={club.syntriq!.slug}
      id={inside.id}
      payment={inside.payment}
      onDone={() => {
        setInside(null);
        settled(inside.id);
      }}
      onClose={() => {
        setInside(null);
        flow.closed?.();
      }}
    />
  );
  return { pay, busy, error, sheet };
}

export function PayButton({ start, label }: { start: (returnPath: string) => Promise<PaymentStart>; label: string }) {
  const club = useClub();
  const t = useT();
  const { pay, busy, error, sheet } = usePay();
  return (
    <div className="flex flex-col gap-1.5">
      <PillButton variant="green" size="lg" disabled={busy} onClick={() => pay(start)}>{busy ? t.live.pay.opening : label}</PillButton>
      <span className="text-[12px] text-muted">{club.test ? t.live.pay.testMode : t.live.pay.toClub}</span>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      {sheet}
    </div>
  );
}

/** Hentenummeret, stort og lett å vise frem. */
export function PickupNumber({ order }: { order: ShopOrderInfo }) {
  const s = useT().live.butikk;
  return (
    <div className="flex flex-col items-center gap-1 rounded-[22px] bg-sg-signal p-4 text-sg-green-deep">
      <span className="text-[13px] font-bold">{s.number}</span>
      <span className="text-[56px] leading-none font-bold tabular">{order.nr}</span>
      {order.pickupPlace && <span className="text-[13px] font-semibold">{fmt(s.pickAt, { place: order.pickupPlace })}</span>}
    </div>
  );
}

/** «I morgen 19:00–20:00». */
export function bookingWhen(b: PortalBooking, now: EpochMs, labels: Parameters<typeof formatDate>[2]): string {
  if (b.order?.pickupAt) return `${formatDate(new Date(b.order.pickupAt), now, labels)} ${formatTime(b.order.pickupAt)}`;
  if (b.order?.collectedAt) return `${formatDate(new Date(b.order.collectedAt), now, labels)} ${formatTime(b.order.collectedAt)}`;
  if (b.startsAt === null) return "";
  const day = formatDate(new Date(b.startsAt), now, labels);
  if (b.type === "kurs") return day;
  return `${day} ${formatTime(b.startsAt)}${b.endsAt ? `–${formatTime(b.endsAt)}` : ""}`;
}

export function Receipt({ booking: b, now, notice }: { booking: PortalBooking; now: EpochMs; /** Noe man må vite om betalingen. */ notice?: string | null }) {
  const club = useClub();
  const t = useT();
  const s = t.live;
  const when = bookingWhen(b, now, t.common);
  const cup = b.type === "turnering";
  const queued = b.status === "venteliste";
  const payInApp = usePaymentMode() === "app" && !!b.priceNok && !(cup && queued);
  const [paid, setPaid] = useState(b.credit);
  const row = (label: string, value: string) => (
    <div className="flex justify-between gap-3">
      <span className="text-muted">{label}</span>
      <b className="text-right font-semibold">{value}</b>
    </div>
  );
  return (
    <LivePage title={queued ? s.turnering.queued : cup || b.type === "kurs" ? s.doneCourse : b.type === "baller" ? s.doneBalls : s.done} lead={queued ? s.turnering.queuedText : cup ? s.turnering.doneText : s.doneText} back={`/${club.slug}`}>
      <span className="grid h-[72px] w-[72px] place-items-center self-center rounded-full bg-sg-signal text-sg-green-deep shadow-sg-check">
        <IconCheck size={34} strokeWidth={2.8} />
      </span>
      {b.code && (
        <div className="flex flex-col items-center gap-1 rounded-[22px] bg-sg-signal p-4 text-sg-green-deep">
          <span className="text-[13px] font-bold">{s.code}</span>
          <span className="text-[44px] leading-none font-bold tracking-[0.14em] tabular">{b.code}</span>
        </div>
      )}
      <GlassCard className="flex flex-col gap-2.5 p-4 text-[14px]">
        {row(s.what, b.title)}
        {when && row(s.when, when)}
        {paid ? <b className="font-semibold">{s.lommebok.pay.paid}</b> : b.priceNok !== null && row(s.price, cup && !b.priceNok ? s.turnering.free : formatPrice(b.priceNok))}
        {notice && !paid && <p role="alert" className="m-0">{notice}</p>}
        {!paid && <WalletPayButton booking={b} now={now} onPaid={() => setPaid(true)} />}
        {paid ? (
          <span className="text-[13px] text-muted">{canCancel({ ...b, payment: "betalt" }, now) ? s.lommebok.pay.cancelRule : s.lommebok.pay.cancelSoon}</span>
        ) : b.type === "baller" ? (
          <span className="text-[12px] text-muted">{s.testPay}</span>
        ) : payInApp ? (
          <>
            <span className="text-[13px] text-muted">{cup ? s.turnering.payNow : s.pay.choose}</span>
            <PayButton start={(back) => getServices().portal.pay(club.syntriq!.slug, b.id, back)} label={s.pay.now} />
          </>
        ) : cup ? (
          <span className="text-[12px] text-muted">{queued ? s.turnering.payIfSpot : b.priceNok ? s.turnering.payAtClub : s.turnering.cancelRule}</span>
        ) : (
          <span className="text-[12px] text-muted">{s.payAtClub}</span>
        )}
      </GlassCard>
      <PillLink href={`/${club.slug}/meg/bookinger`}>{s.seeMine}</PillLink>
    </LivePage>
  );
}
