"use client";
import Link from "next/link";
import { useState } from "react";
import { Segmented } from "@/components/club/BookingParts";
import { useClub } from "@/components/club/ClubContext";
import { DatePicker } from "@/components/club/DatePicker";
import { MODULE_ICON, moduleHref } from "@/components/club/moduleLinks";
import { PageHeader } from "@/components/club/PageHeader";
import { Screen } from "@/components/club/Screen";
import { PayChoice, useFit } from "@/components/wallet/WalletPay";
import { WalletBuckets } from "@/components/wallet/WalletBuckets";
import { ClubPhoto } from "@/components/ui/ClubPhoto";
import { IconChevronRight, IconLock } from "@/components/ui/icons";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { addDays } from "@/lib/domain/booking";
import { BookingRejected, isoDate, osloTime, parseClock, startOptions, type Contact, type TimeKind, type TimeResource } from "@/lib/domain/portal";
import type { EpochMs } from "@/lib/domain/types";
import { formatDate, formatKr } from "@/lib/format";
import { useNow, useWallet } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { GolfBoxLink } from "./GolfBoxLink";
import { TrainingRow } from "./TrainingPage";
import { ContactFields, LivePage, LoadGate, Note, OrderBar, Receipt, useLoad, useOrder, usePay, usePaymentMode } from "./parts";

/** Booking mot Syntriq-portalen (klubber med `syntriq`). Bookingene havner i klubbens vanlige lister i portalen. */

const cell = (on: boolean, ok: boolean) =>
  `flex min-h-[58px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 ${
    on ? "bg-sg-signal text-sg-green-deep" : ok ? "border border-white/16 bg-white/10" : "border border-white/6 bg-white/4 text-white/30"
  }`;
const choice = (on: boolean) => `glass flex items-center gap-3 rounded-[22px] p-4 text-left disabled:opacity-60 ${on ? "!border-sg-signal bg-sg-signal/12" : ""}`;

/** Simulator og protime: dag, tid og hvem som er ledig. */
export function LiveTimePage({ kind }: { kind: TimeKind }) {
  const now = useNow();
  return now === undefined ? null : <TimePage kind={kind} now={now} />;
}

function TimePage({ kind, now }: { kind: TimeKind; now: EpochMs }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live;
  const [day, setDay] = useState(0);
  const [min, setMin] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [loaded, reload] = useLoad(`${slug}.${kind}`, () => getServices().portal.times(slug, kind));
  const order = useOrder(reload);
  const mode = usePaymentMode();
  const payText = mode === "app" ? s.pay.after : s.payAtClub;

  const resources = loaded.state === "ready" ? loaded.data : [];
  const date = addDays(new Date(now), day);
  const iso = isoDate(date);
  const options = startOptions(resources, iso, now);
  const sel = options.find((o) => o.min === min && o.free.length > 0);
  const resource = sel && resources.find((r) => r.id === (picked && sel.free.includes(picked) ? picked : sel.free[0]));
  const dayLabel = formatDate(date, now, t.common);
  const fit = useFit(resource && sel ? { resource, date: iso, startMin: sel.min } : null);
  const [wantsCredit, setWantsCredit] = useState(true);
  const [unpaid, setUnpaid] = useState<string | null>(null);
  const credit = wantsCredit && fit?.enough === true;

  /** Timen bookes først, og så trekkes den fra lommeboka. Går ikke det, er timen fortsatt booket og kan betales som ellers. */
  async function book(r: TimeResource, startMin: number, c: Contact) {
    const b = await getServices().portal.bookTime(slug, r, iso, startMin, c);
    if (!credit) return b;
    try {
      await getServices().wallet.pay(slug, b.id);
      return { ...b, credit: true, payment: "betalt" as const, canPay: false };
    } catch (e) {
      setUnpaid(fmt(s.lommebok.pay.failed, { why: e instanceof BookingRejected ? e.message : s.offline }));
      return b;
    }
  }

  if (order.receipt) return <Receipt booking={order.receipt} now={now} notice={unpaid} />;
  return (
    <LivePage title={s[kind].title} lead={s[kind].lead} back={`/${club.slug}/book`}>
      <SectionHeader title={s.pickDay} aside={dayLabel} />
      <DatePicker now={now} value={day} onChange={setDay} />
      <SectionHeader title={s.pickTime} className="mt-1" />
      <LoadGate of={loaded} retry={reload}>
        {() =>
          resources.length === 0 ? (
            <Note>{s.closed}</Note>
          ) : (
            <>
              {options.every((o) => o.free.length === 0) && <Note>{s.noneFree}</Note>}
              <div role="radiogroup" aria-label={s.pickTime} className="grid grid-cols-4 gap-2">
                {options.map((o) => {
                  const on = o === sel;
                  const ok = o.free.length > 0;
                  return (
                    <button key={o.min} type="button" role="radio" aria-checked={on} disabled={!ok} onClick={() => setMin(o.min)} className={cell(on, ok)}
                      aria-label={`${o.label}, ${ok ? resources.filter((r) => o.free.includes(r.id)).map((r) => r.title).join(", ") : s.full}`}>
                      <b className="text-[16px] font-semibold tabular">{o.label}</b>
                      {resources.length > 1 && (
                        <span aria-hidden className="flex gap-1.5 text-[12px] font-bold tabular">
                          {resources.map((r, i) => (
                            <span key={r.id} className={o.free.includes(r.id) ? "" : "opacity-30"}>{i + 1}</span>
                          ))}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {sel && resources.length > 1 && (
                <>
                  <SectionHeader title={s.pickResource} className="mt-1" />
                  <div role="radiogroup" aria-label={s.pickResource} className="grid grid-cols-3 gap-2">
                    {resources.map((r) => {
                      const ok = sel.free.includes(r.id);
                      const on = r === resource;
                      return (
                        <button key={r.id} type="button" role="radio" aria-checked={on} disabled={!ok} onClick={() => setPicked(r.id)} className={cell(on, ok)}>
                          <b className="text-[14px] font-semibold">{r.title}</b>
                          <span className="text-[12px]">{ok ? formatKr(r.priceNok) : s.full}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              {fit && resource && (fit.enough || fit.have > 0) && (
                <>
                  <SectionHeader title={s.lommebok.pay.title} className="mt-1" />
                  <PayChoice fit={fit} priceNok={resource.priceNok} credit={credit} onChange={setWantsCredit} />
                </>
              )}
              <ContactFields value={order.contact} onChange={order.setContact} />
            </>
          )
        }
      </LoadGate>
      <OrderBar
        summary={resource && sel ? (credit ? resource.title : `${resource.title} · ${formatKr(resource.priceNok)}`) : s.nothingPicked}
        sub={resource && sel ? `${dayLabel} ${sel.label} · ${fmt(s.minutes, { n: resource.slotMin })} · ${credit ? s.lommebok.pay.bar : payText}` : s.pickTime}
        label={s.book}
        disabled={!resource}
        busy={order.busy}
        error={order.error}
        onClick={() => resource && sel && order.submit((c) => book(resource, sel.min, c))}
      />
    </LivePage>
  );
}

/** 150 → «2 t 30 min». */
const duration = (min: number, s: { hours: string; hoursMin: string }) => fmt(min % 60 ? s.hoursMin : s.hours, { h: Math.floor(min / 60), m: min % 60 });

export function LiveCartPage() {
  const now = useNow();
  return now === undefined ? null : <CartPage now={now} />;
}

function CartPage({ now }: { now: EpochMs }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live;
  const [day, setDay] = useState(0);
  const [start, setStart] = useState<string | null>(null);
  const [holes, setHoles] = useState(18);
  const date = addDays(new Date(now), day);
  const iso = isoDate(date);
  const [loaded, reload] = useLoad(`${slug}.${iso}`, () => getServices().portal.carts(slug, iso));
  const order = useOrder(reload);
  const mode = usePaymentMode();
  const payText = mode === "app" ? s.pay.after : s.payAtClub;
  const options = (loaded.state === "ready" && loaded.data) || [];
  const cart = options.find((o) => o.holes === holes) ?? options.at(-1);
  const slots = (cart?.slots ?? []).map((x) => ({ ...x, ok: x.free > 0 && osloTime(iso, parseClock(x.start) ?? 0) > now }));
  const sel = slots.find((x) => x.start === start && x.ok);
  const dayLabel = formatDate(date, now, t.common);

  if (order.receipt) return <Receipt booking={order.receipt} now={now} />;
  return (
    <LivePage title={s.golfbil.title} lead={s.golfbil.lead} back={`/${club.slug}/book`}>
      <SectionHeader title={s.pickDay} aside={dayLabel} />
      <DatePicker now={now} value={day} onChange={setDay} />
      <LoadGate of={loaded} retry={reload}>
        {(data) =>
          !data ? (
            <Note>{s.closed}</Note>
          ) : (
            <>
              {options.length > 1 && (
                <>
                  <SectionHeader title={s.golfbil.pickHoles} className="mt-1" />
                  <Segmented
                    label={s.golfbil.pickHoles}
                    options={options.map((o) => ({ title: fmt(s.golfbil.holes, { n: o.holes }), sub: `${duration(o.minutes, s.golfbil)} · ${formatKr(o.priceNok)}` }))}
                    value={options.findIndex((o) => o === cart)}
                    onChange={(i) => setHoles(options[i]!.holes)}
                  />
                </>
              )}
              <SectionHeader title={s.pickTime} className="mt-1" />
              {slots.every((x) => !x.ok) && <Note>{s.noneFree}</Note>}
              <div role="radiogroup" aria-label={s.pickTime} className="grid grid-cols-4 gap-2">
                {slots.map((x) => (
                  <button key={x.start} type="button" role="radio" aria-checked={x === sel} disabled={!x.ok} onClick={() => setStart(x.start)} className={cell(x === sel, x.ok)}>
                    <b className="text-[16px] font-semibold tabular">{x.start}</b>
                    <span className="text-[12px]">{x.ok ? fmt(s.free, { n: x.free }) : s.full}</span>
                  </button>
                ))}
              </div>
              <ContactFields value={order.contact} onChange={order.setContact} />
            </>
          )
        }
      </LoadGate>
      <OrderBar
        summary={sel && cart ? [s.golfbil.title, options.length > 1 && fmt(s.golfbil.holes, { n: cart.holes }), formatKr(cart.priceNok)].filter(Boolean).join(" · ") : s.nothingPicked}
        sub={sel ? `${dayLabel} ${sel.start}, ${fmt(s.back, { time: sel.end })} · ${payText}` : s.pickTime}
        label={s.book}
        disabled={!sel}
        busy={order.busy}
        error={order.error}
        onClick={() => sel && cart && order.submit((c) => getServices().portal.bookCart(slug, iso, sel.start, cart.holes, c))}
      />
    </LivePage>
  );
}

export function LiveCoursePage() {
  const now = useNow();
  return now === undefined ? null : <CoursePage now={now} />;
}

function CoursePage({ now }: { now: EpochMs }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live;
  const [id, setId] = useState<string | null>(null);
  const [loaded, reload] = useLoad(slug, () => getServices().portal.courses(slug));
  const order = useOrder(reload);
  const mode = usePaymentMode();
  const payText = mode === "app" ? s.pay.after : s.payAtClub;
  const courses = loaded.state === "ready" ? loaded.data : [];
  const sel = courses.find((c) => c.id === id && c.open);
  const day = (iso: string | null) => (iso ? formatDate(new Date(`${iso}T12:00:00`), now, t.common) : "");

  if (order.receipt) return <Receipt booking={order.receipt} now={now} />;
  return (
    <LivePage title={s.kurs.title} lead={s.kurs.lead} back={`/${club.slug}/book`}>
      <LoadGate of={loaded} retry={reload}>
        {() =>
          courses.length === 0 ? (
            <Note>{s.noCourses}</Note>
          ) : (
            <>
              {courses.map((c) => (
                <button key={c.id} type="button" aria-pressed={c === sel} disabled={!c.open} onClick={() => setId(c.id)} className={choice(c === sel)}>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="text-[17px] font-semibold">{c.title}</b>
                    <span className="text-[13px] text-muted">{[day(c.date), c.schedule].filter(Boolean).join(" · ")}</span>
                    {c.description && <span className="text-[13px] text-muted">{c.description}</span>}
                    <span className="text-[13px] font-semibold text-sg-signal-soft">
                      {c.seatsLeft === 0 ? s.courseFull : !c.open ? s.courseClosed : c.seatsLeft !== null ? fmt(s.seatsLeft, { n: c.seatsLeft }) : ""}
                    </span>
                  </span>
                  {c.priceNok !== null && <b className="flex-none text-[16px]">{formatKr(c.priceNok)}</b>}
                </button>
              ))}
              <ContactFields value={order.contact} onChange={order.setContact} />
            </>
          )
        }
      </LoadGate>
      <OrderBar
        summary={sel?.title ?? s.nothingPicked}
        sub={sel ? [day(sel.date), payText].filter(Boolean).join(" · ") : s.kurs.lead}
        label={s.enroll}
        disabled={!sel}
        busy={order.busy}
        error={order.error}
        onClick={() => sel && order.submit((c) => getServices().portal.bookCourse(slug, sel.id, c))}
      />
    </LivePage>
  );
}

/** Rangeballer: velg pakke, få koden til ballmaskinen. Med Stripe koblet til betaler man først, og koden kommer etterpå. Ellers testkjøp (bare testkunden). */
export function LiveBallsPage() {
  const now = useNow();
  return now === undefined ? null : <BallsPage now={now} />;
}

function BallsPage({ now }: { now: EpochMs }) {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const t = useT();
  const s = t.live;
  const [id, setId] = useState<string | null>(null);
  const [loaded, reload] = useLoad(slug, () => getServices().portal.balls(slug));
  const order = useOrder(reload);
  const mode = usePaymentMode();
  const pay = usePay();
  const wallet = useWallet(club);
  const products = loaded.state === "ready" ? loaded.data : [];
  const sel = products.find((p) => p.id === id) ?? products[0];

  if (order.receipt) return <Receipt booking={order.receipt} now={now} />;
  return (
    <LivePage title={s.baller.title} lead={s.baller.lead} back={`/${club.slug}`}>
      <TrainingRow />
      {wallet?.state === "ready" && (wallet.data.codes.length > 0 || wallet.data.items.some((i) => i.kind === "balls")) && (
        <>
          <SectionHeader title={s.lommebok.toUse} href={`/${club.slug}/meg/lommebok`} linkLabel={s.lommebok.open} arrow />
          <WalletBuckets wallet={wallet.data} />
          <SectionHeader title={s.buyNow} className="mt-1" />
        </>
      )}
      <LoadGate of={loaded} retry={reload}>
        {() =>
          products.length === 0 ? (
            <Note>{s.noBalls}</Note>
          ) : (
            products.map((p) => (
              <button key={p.id} type="button" aria-pressed={p === sel} onClick={() => setId(p.id)} className={choice(p === sel)}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <b className="text-[17px] font-semibold">{p.title}</b>
                  <span className="text-[13px] text-muted">{fmt(s.balls, { n: p.balls })}</span>
                </span>
                <b className="flex-none text-[16px]">{formatKr(p.priceNok)}</b>
              </button>
            ))
          )
        }
      </LoadGate>
      <OrderBar
        summary={sel ? `${fmt(s.balls, { n: sel.balls })} · ${formatKr(sel.priceNok)}` : s.nothingPicked}
        sub={mode === "app" ? (club.test ? s.pay.testMode : s.pay.toClub) : s.testPay}
        label={mode === "app" ? s.buyNow : s.buy}
        disabled={!sel || mode === undefined || mode === "club"}
        busy={order.busy || pay.busy}
        error={order.error ?? pay.error}
        onClick={() => {
          if (!sel) return;
          if (mode === "app") void pay.pay((back) => getServices().portal.payBalls(slug, sel.id, back));
          else void order.submit(() => getServices().portal.buyBalls(slug, sel.id), false);
        }}
      />
      {pay.sheet}
    </LivePage>
  );
}

const ROWS = ["simulator", "golfbil", "protime", "kurs", "ballmaskin"] as const;

/** Book-fanen for klubber som er koblet til portalen: bare det klubben har, uten oppdiktede priser. */
export function LiveBookIndex() {
  const club = useClub();
  const t = useT();
  return (
    <Screen>
      <PageHeader title={t.live.bookTitle} sub={t.live.bookSub} />
      <main className="flex flex-col gap-2.5 px-4">
        {/* Testkundene først. De andre klubbene får den når de har sagt ja. */}
        {club.test && (
          <>
            <GolfBoxLink className="glass flex items-center gap-3 rounded-[22px] py-2 pr-2.5 pl-2 transition active:scale-[0.99]">
              <ClubPhoto src={club.images.startid} icon={MODULE_ICON.startid} className="h-14 w-14 flex-none rounded-[16px]" iconSize={22} />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-[15px] font-semibold">{t.home.teeTime.title}</b>
                <span className="text-[12px] text-muted">{t.home.teeTime.lead}</span>
              </span>
              <IconChevronRight size={16} className="flex-none text-white/50" />
            </GolfBoxLink>
            <p className="m-0 mb-1.5 flex gap-1.5 px-2 text-[12px] leading-snug text-muted">
              <IconLock size={14} className="mt-px flex-none" />
              {t.home.teeTime.hint}
            </p>
          </>
        )}
        {ROWS.filter((m) => club.features.modules[m]).map((m) => {
          const s = t.live[m === "ballmaskin" ? "baller" : m];
          return (
            <Link key={m} href={moduleHref(club, m).href} className="glass flex items-center gap-3 rounded-[22px] py-2 pr-2.5 pl-2 transition active:scale-[0.99]">
              <ClubPhoto src={club.images[m]} icon={MODULE_ICON[m]} className="h-14 w-14 flex-none rounded-[16px]" iconSize={22} />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-[15px] font-semibold">{s.title}</b>
                <span className="text-[12px] text-muted">{s.lead}</span>
              </span>
              <IconChevronRight size={16} className="flex-none text-white/50" />
            </Link>
          );
        })}
      </main>
    </Screen>
  );
}
