"use client";
import { useEffect, useState } from "react";
import { AiTrainerRow } from "@/components/aitrainer/AiTrainerPage";
import { BonusRow } from "@/components/bonus/BonusCard";
import { useClub } from "@/components/club/ClubContext";
import { SafeGolfRow } from "@/components/club/MePage";
import { PageHeader } from "@/components/club/PageHeader";
import { Screen } from "@/components/club/Screen";
import { WalletRow } from "@/components/wallet/WalletCard";
import { WalletPayButton } from "@/components/wallet/WalletPay";
import { GlassCard } from "@/components/ui/GlassCard";
import { GlassRow } from "@/components/ui/GlassRow";
import { IconCalendar } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { BookingRejected, canCancel, splitBookings, type Contact, type PortalBooking } from "@/lib/domain/portal";
import { canRate, followedOrders, inBubble } from "@/lib/domain/shop";
import type { EpochMs } from "@/lib/domain/types";
import { formatPrice } from "@/lib/format";
import { useAccount, useNow } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { AccountCard } from "./AccountParts";
import { OrderLines } from "./OrderBubble";
import { MyClubs } from "./MyClubs";
import { CourseMapRow } from "./CourseMapPage";
import { ChangePickup } from "./PickupTime";
import { OrderFeedbackForm, useOrderFeedback } from "./OrderFeedback";
import { TrackmanRow } from "./TrackmanPage";
import { LessonsRow } from "./TrainingPage";
import { bookingWhen, LivePage, LoadGate, Note, PayButton, PickupNumber, useLoad } from "./parts";

/**
 * Meg → Bookinger og kjøp mot portalen, med status fra klubben: kommende øverst, tidligere under. En bestilling i butikken
 * som er på vei, ligger i boblen (OrderBubble) til den er hentet og avsluttet.
 */
export function LiveBookingsPage() {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live;
  const now = useNow();
  const [loaded, reload] = useLoad(slug, async () => {
    await getServices().account.sync();
    return getServices().portal.mine(slug);
  });
  const account = useAccount();
  // Avsluttes boblen mens man står her, skal kjøpet komme i listen med en gang.
  useEffect(() => getServices().portal.subscribe(reload), [reload]);
  // Følg med til bestillingen i butikken er hentet.
  const following = loaded.state === "ready" && loaded.data !== null && followedOrders(loaded.data).length > 0;
  useEffect(() => {
    if (!following) return;
    const timer = setInterval(() => document.visibilityState === "visible" && reload(), 20_000);
    return () => clearInterval(timer);
  }, [following, reload]);
  return (
    <LivePage title={s.mine} lead={account ? s.mineAccount : s.mineSub} back={`/${club.slug}/meg`} bottom="nav">
      <LoadGate of={loaded} retry={reload}>
        {(list) =>
          now === undefined ? null : list === null ? (
            <Note>{s.mineOff}</Note>
          ) : (
            <Sections list={list} now={now} onChange={reload} />
          )
        }
      </LoadGate>
      <PillLink href={`/${club.slug}/book`} variant="glass" className="mt-1 self-start">{s.bookMore}</PillLink>
    </LivePage>
  );
}

function Sections({ list, now, onChange }: { list: PortalBooking[]; now: EpochMs; onChange: () => void }) {
  const s = useT().live;
  const listed = list.filter((b) => !inBubble(b, now));
  const { upcoming, past } = splitBookings(listed, now);
  const cards = (of: PortalBooking[]) => of.map((b) => <BookingCard key={b.id} booking={b} now={now} onChange={onChange} />);
  if (list.length === 0) return <Note>{s.mineEmpty}</Note>;
  return (
    <>
      <SectionHeader title={s.mineUpcoming} />
      {listed.length < list.length && <Note>{s.butikk.bubble.inBubble}</Note>}
      {upcoming.length === 0 && listed.length === list.length && <Note>{s.noUpcoming}</Note>}
      {cards(upcoming)}
      {past.length > 0 && <SectionHeader title={s.minePast} className="mt-3" />}
      {cards(past)}
    </>
  );
}

function BookingCard({ booking: b, now, onChange }: { booking: PortalBooking; now: EpochMs; onChange: () => void }) {
  const club = useClub();
  const t = useT();
  const s = t.live;
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setBusy(true);
    setError(null);
    try {
      await getServices().portal.cancel(club.syntriq!.slug, b);
      setAsking(false);
      if (b.credit) void getServices().wallet.load(club.syntriq!.slug, true);
      onChange();
    } catch (e) {
      setError(e instanceof BookingRejected ? e.message : s.offline);
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard as="article" className={`flex flex-col gap-2.5 p-4 ${b.status === "bekreftet" || b.status === "venteliste" ? "" : "opacity-70"}`}>
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <b className="text-[17px] font-semibold">{b.order?.lines.length ? fmt(s.butikk.orderNr, { n: b.order.nr }) : b.title}</b>
          <span className="text-[13px] text-muted">{[bookingWhen(b, now, t.common), b.priceNok === null || b.credit ? "" : formatPrice(b.priceNok)].filter(Boolean).join(" · ")}</span>
        </span>
        <span className={`flex-none text-[13px] font-semibold ${b.status === "bekreftet" ? "text-sg-signal-soft" : "text-muted"}`}>{b.order ? (b.order.status === "ny" && b.order.feedback && !b.order.started ? s.butikk.bubble.steps.mottatt : s.butikk.status[b.order.status]) : s.status[b.status]}</span>
      </div>
      {b.order && b.order.lines.length > 0 && <OrderLines booking={{ ...b, order: b.order }} />}
      {b.order && b.status === "bekreftet" && b.order.status !== "venter" && <PickupNumber order={b.order} />}
      {b.order?.change && b.status === "bekreftet" && <ChangePickup slug={club.syntriq!.slug} booking={{ ...b, order: b.order }} now={now} />}
      {b.order?.status === "hentet" && <span className="text-[12px] text-muted">{s.butikk.wrong}</span>}
      {b.order?.feedback?.stars && <span className="text-[13px] text-muted">{fmt(s.butikk.feedback.given, { n: b.order.feedback.stars })}</span>}
      {b.order && canRate(b.order, now) && <LateFeedback bookingId={b.id} />}
      {b.payment && b.payment !== "avbrutt" && <span className="text-[13px] font-semibold">{b.credit ? s.lommebok.pay.paid : s.pay.states[b.payment]}</span>}
      <WalletPayButton booking={b} now={now} onPaid={onChange} />
      {b.canPay && <PayButton start={(back) => getServices().portal.pay(club.syntriq!.slug, b.id, back)} label={s.pay.now} />}
      {b.code && b.status === "bekreftet" && (
        <span className="flex items-baseline justify-between text-[13px] text-muted">
          {b.type === "turnering" ? s.turnering.code : s.code}
          <b className="text-[22px] font-bold tracking-[0.1em] text-white tabular">{b.code}</b>
        </span>
      )}
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      {canCancel(b, now) ? (
        asking ? (
          <div className="flex gap-2">
            <PillButton disabled={busy} onClick={cancel}>{busy ? s.sending : b.type === "turnering" ? s.turnering.withdrawSure : b.credit ? s.lommebok.pay.cancel : b.payment === "betalt" ? s.pay.cancelRefund : s.cancelSure}</PillButton>
            <PillButton variant="glass" disabled={busy} onClick={() => setAsking(false)}>{s.cancelKeep}</PillButton>
          </div>
        ) : (
          <PillButton variant="glass" className="self-start" onClick={() => setAsking(true)}>{b.type === "turnering" ? s.turnering.withdraw : s.cancel}</PillButton>
        )
      ) : (
        b.status === "bekreftet" &&
        (b.type === "kurs" || b.type === "butikk" || (b.type === "turnering" && b.startsAt !== null && b.startsAt > now) || (b.type === "pakke" && !b.canPay) ? (
          <span className="text-[12px] text-muted">{s.askClub}</span>
        ) : (
          b.type !== "baller" && b.payment === "betalt" && b.startsAt !== null && b.startsAt > now && <span className="text-[12px] text-muted">{b.credit ? s.lommebok.pay.tooLate : s.pay.tooLate}</span>
        ))
      )}
    </GlassCard>
  );
}

/** Lukket man boblen uten å svare, kan man gi tilbakemelding her. */
function LateFeedback({ bookingId }: { bookingId: string }) {
  const slug = useClub().syntriq!.slug;
  const s = useT().live.butikk.feedback;
  const [open, setOpen] = useState(false);
  const feedback = useOrderFeedback(slug, bookingId);
  if (!open) return <PillButton variant="glass" className="self-start" onClick={() => setOpen(true)}>{s.give}</PillButton>;
  return <OrderFeedbackForm of={feedback} label={feedback.stars === null ? s.finish : s.send} onDone={() => setOpen(false)} />;
}

/** Meg for klubber som er koblet til portalen (øverst til høyre; om klubben ligger på Info). Kontoen (Apple/Google) er valgfri, og ingen medlemsprofil diktes opp. */
export function LiveMePage() {
  const club = useClub();
  const t = useT();
  const s = t.live;
  const [contact, setContact] = useState<Contact | null>(null);
  const account = useAccount();
  // Logger man ut, glemmes opplysningene på telefonen også.
  useEffect(() => setContact(getServices().portal.contact()), [account]);
  return (
    <Screen>
      <PageHeader title={t.me.title} sub={s.meSub} right={null} />
      <main className="flex flex-col gap-3 px-4">
        <AccountCard />
        <MyClubs loginSlug={club.slug} current={club.slug} />
        <GlassCard className="px-3.5">
          <GlassRow href={`/${club.slug}/meg/bookinger`} icon={IconCalendar} title={s.mine} sub={account ? s.mineAccount : s.mineSub} last />
        </GlassCard>
        <WalletRow />
        <BonusRow />
        <AiTrainerRow />
        <LessonsRow />
        <CourseMapRow href={`/${club.slug}/meg/baner`} />
        <TrackmanRow />
        <GlassCard className="flex flex-col items-start gap-2 p-4 text-[14px]">
          <h2 className="m-0 text-[17px] font-semibold">{s.details}</h2>
          {contact?.name ? (
            <>
              <span className="text-muted">
                {contact.name}
                <br />
                {contact.phone}
                <br />
                {contact.email}
              </span>
              <PillButton
                variant="glass"
                onClick={() => {
                  getServices().portal.forgetContact();
                  setContact(null);
                }}
              >
                {s.forget}
              </PillButton>
            </>
          ) : (
            <span className="text-muted">{s.detailsNone}</span>
          )}
        </GlassCard>
        {club.features.safegolf && <SafeGolfRow sub={t.live.safegolf.privacyTitle} />}
      </main>
    </Screen>
  );
}
