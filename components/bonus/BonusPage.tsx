"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { LoginButtons, useAction, useProviders } from "@/components/live/AccountParts";
import { LivePage, Note } from "@/components/live/parts";
import { GlassCard } from "@/components/ui/GlassCard";
import { IconCalendar, IconCheck, IconChevronDown, IconClock, IconGift } from "@/components/ui/icons";
import { PillButton, PillLink } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { allBonuses, blockedFor, checkInCode, featured, isCoupon, kindFromHash, progress, readyPrizes, stepAction, type BlockedDays, type Bonus, type BonusKind, type BonusPackage, type BonusPrize, type BonusRounds, type BonusStep } from "@/lib/domain/bonus";
import { capitalize, formatLongDate } from "@/lib/format";
import { useAccount, useBonus, useNow } from "@/lib/hooks/useServices";
import { useSeenBonus } from "@/lib/hooks/useSeenBonus";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { behindPhone } from "@/lib/phoneFrame";
import { getServices } from "@/lib/services";
import { leftText, togoText } from "./BonusCard";
import { CheckInScanner } from "./CheckInScanner";
import { CouponOverlay } from "./CouponOverlay";
import { BonusRing, STEP_ICON } from "./parts";
import { QuizOverlay } from "./QuizOverlay";
import { MyRounds, RoundsConsent } from "./Rounds";

/** Alle bonusene i klubben under hverandre, hvor langt man er kommet, og premiene man har fått. Alt telles på serveren. */
export function BonusPage() {
  const club = useClub();
  const t = useT();
  const s = t.live.bonus;
  const account = useAccount();
  const bonus = useBonus(club.syntriq!.slug, true);
  const [scan, setScan] = useState<{ code?: string } | null>(null);
  const [scannedOut, setScannedOut] = useState(false);

  // Skannet med kamera-appen: koden ligger etter # i adressen, og brukes med en gang.
  useEffect(() => {
    if (behindPhone()) return;
    const take = () => {
      const code = checkInCode(window.location.hash);
      if (!code) return;
      window.history.replaceState(window.history.state, "", window.location.pathname);
      if (getServices().account.snapshot()) setScan({ code });
      else setScannedOut(true);
    };
    take();
    window.addEventListener("hashchange", take);
    return () => window.removeEventListener("hashchange", take);
  }, []);

  const data = bonus?.state === "ready" ? bonus.data : null;
  return (
    <>
      <LivePage title={s.title} lead={s.lead} back={`/${club.slug}`} bottom="nav" profile>
        {account === undefined || (account && bonus === undefined) ? (
          <div className="glass h-[180px] animate-pulse rounded-[22px]" aria-busy aria-label={t.live.loading} />
        ) : account === null ? (
          <SignedOut scanned={scannedOut} />
        ) : bonus?.state === "error" ? (
          <GlassCard className="flex flex-col items-start gap-3 p-4">
            <p role="alert" className="m-0 text-[14px]">{t.live.offline}</p>
            <PillButton size="sm" onClick={() => void getServices().bonus.load(club.syntriq!.slug, true)}>{t.live.retry}</PillButton>
          </GlassCard>
        ) : !data ? (
          <Note>{fmt(s.off, { club: club.name })}</Note>
        ) : (
          <Ready bonus={data} onScan={() => setScan({})} />
        )}
      </LivePage>
      {scan && <CheckInScanner code={scan.code} onClose={() => setScan(null)} />}
    </>
  );
}

function SignedOut({ scanned }: { scanned: boolean }) {
  const club = useClub();
  const s = useT().live.bonus;
  const providers = useProviders();
  return (
    <>
      {scanned && <p role="alert" className="glass m-0 rounded-[18px] px-4 py-3 text-[14px]">{s.scan.signIn}</p>}
      <GlassCard className="flex flex-col gap-3 rounded-[26px] p-4">
        <span aria-hidden className="grid h-14 w-14 place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconGift size={28} /></span>
        <h2 className="m-0 text-[22px] leading-tight font-semibold">{s.signIn.title}</h2>
        <p className="m-0 text-[15px] text-muted">{fmt(s.signIn.text, { club: club.name })}</p>
        {providers?.length === 0 ? <p className="m-0 text-[14px]">{s.signIn.off}</p> : !!providers && <LoginButtons providers={providers} />}
      </GlassCard>
    </>
  );
}

function Ready({ bonus, onScan }: { bonus: Bonus; onScan: () => void }) {
  const club = useClub();
  const s = useT().live.bonus;
  const list = allBonuses(bonus);
  /** Bonusene som er foldet ut. Den man er på vei mot, står åpen fra start. */
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set([featured(bonus)?.id ?? ""]));
  const cards = useRef(new Map<string, HTMLElement>());
  const prizes = useRef<HTMLDivElement>(null);
  const [quiz, setQuiz] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const fresh = useSeenBonus(club.slug, bonus.joined ? bonus : null);
  const news = bonus.prizes.filter((p) => p.status === "ready" && fresh(p.id));
  const ready = readyPrizes(bonus).length;
  const playing = bonus.member && bonus.joined;
  const goTo = (el: HTMLElement | null | undefined) => el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const show = (k: BonusKind) => {
    const p = list.find((x) => x.kind === k);
    if (!p) return;
    setOpen((o) => new Set(o).add(p.id));
    requestAnimationFrame(() => goTo(cards.current.get(p.id)));
  };
  // Kom man fra et kort på forsiden, åpnes den bonusen, og bare den.
  useEffect(() => {
    const kind = kindFromHash(window.location.hash);
    const p = kind && list.find((x) => x.kind === kind);
    if (p) setOpen(new Set([p.id]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
      {news.length > 0 && (
        <div role="status" className="flex items-center gap-3 rounded-[22px] bg-sg-signal p-4 text-sg-green-deep">
          <span aria-hidden className="ck-pop grid h-11 w-11 flex-none place-items-center rounded-full bg-sg-green-deep text-sg-signal"><IconGift size={22} /></span>
          <span className="flex flex-col">
            <b className="text-[17px] font-bold">{s.fresh}</b>
            <span className="text-[14px]">{fmt(s.freshText, { prize: news.map((p) => p.name).join(", ") })}</span>
          </span>
        </div>
      )}
      {!bonus.member ? <NotMember /> : !bonus.joined && <Join />}
      {ready > 0 && news.length === 0 && (
        <button type="button" onClick={() => goTo(prizes.current)} className="glass flex min-h-[56px] items-center gap-3 rounded-[22px] px-3 text-left text-[15px] font-semibold transition active:scale-[0.98]">
          <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconGift size={19} /></span>
          <span className="flex-1">{ready === 1 ? s.all.ready.one : fmt(s.all.ready.some, { n: ready })}</span>
          <IconChevronDown size={18} className="text-white/70" />
        </button>
      )}
      {list.length === 0 && <Note>{s.nothing}</Note>}
      {list.map((p) => (
        <Package
          key={p.id}
          of={p}
          box={(el) => void (el ? cards.current.set(p.id, el) : cards.current.delete(p.id))}
          open={open.has(p.id)}
          onToggle={() => setOpen((o) => { const n = new Set(o); if (!n.delete(p.id)) n.add(p.id); return n; })}
          blocked={blockedFor(p, bonus)}
          rounds={bonus.rounds}
          active={playing}
          fresh={fresh}
          onScan={onScan}
          onConsent={() => setConsent(true)}
          onQuiz={setQuiz}
          onMonth={list.some((x) => x.kind === "month") ? () => show("month") : undefined}
        />
      ))}
      {(playing || bonus.prizes.length > 0) && <div ref={prizes} className="flex scroll-mt-20 flex-col gap-3"><Prizes list={bonus.prizes} /></div>}
      {bonus.badges.length > 0 && (
        <>
          <SectionHeader title={s.badges} className="mt-3" />
          <ul className="flex flex-wrap gap-2">
            {bonus.badges.map((b, i) => <li key={b + i} className="glass flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold"><IconCheck size={15} strokeWidth={2.6} className="text-sg-signal-soft" />{b}</li>)}
          </ul>
        </>
      )}
      {playing && bonus.rounds?.consent && <MyRounds of={bonus.rounds} />}
      {playing && <Leave />}
      {consent && bonus.rounds && <RoundsConsent version={bonus.rounds.version} onClose={() => setConsent(false)} />}
      {quiz && <QuizOverlay id={quiz} onClose={() => setQuiz(null)} />}
    </>
  );
}

function NotMember() {
  const club = useClub();
  const s = useT().live.bonus.member;
  const status = useAccount()?.memberships[club.syntriq!.slug];
  return (
    <GlassCard className="flex flex-col items-start gap-3 p-4">
      <h2 className="m-0 text-[20px] leading-tight font-semibold">{s.title}</h2>
      <p className="m-0 text-[14px] text-muted">{status === "venter" ? s.waiting : status === "avslatt" ? s.denied : s.none}</p>
      {status === undefined && <PillLink href={`/${club.slug}/logg-inn`}>{s.choose}</PillLink>}
    </GlassCard>
  );
}

/** Man slår det på selv, og får vite hva som lagres før man gjør det. */
function Join() {
  const slug = useClub().syntriq!.slug;
  const s = useT().live.bonus.join;
  const { busy, error, run } = useAction();
  return (
    <GlassCard className="flex flex-col gap-3 rounded-[26px] p-4">
      <h2 className="m-0 text-[22px] leading-tight font-semibold">{s.title}</h2>
      <p className="m-0 text-[15px]">{s.text}</p>
      <p className="m-0 text-[13px] text-muted">{s.privacy}</p>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      <PillButton variant="green" size="lg" disabled={busy} onClick={() => run(() => getServices().bonus.join(slug))}>{busy ? s.busy : s.button}</PillButton>
    </GlassCard>
  );
}

function Leave() {
  const club = useClub();
  const router = useRouter();
  const s = useT().live.bonus.leave;
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  if (!asking) return <button type="button" onClick={() => setAsking(true)} className="mt-3 min-h-11 self-start text-[14px] font-semibold text-muted underline underline-offset-4">{s.open}</button>;
  return (
    <GlassCard className="mt-3 flex flex-col gap-3 p-4">
      <p className="m-0 text-[14px]">{s.text}</p>
      {error && <p role="alert" className="m-0 text-[13px]">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <PillButton disabled={busy} onClick={() => run(async () => (await getServices().bonus.leave(club.syntriq!.slug), router.push(`/${club.slug}/meg`)))}>{busy ? s.busy : s.sure}</PillButton>
        <PillButton variant="glass" disabled={busy} onClick={() => setAsking(false)}>{s.keep}</PillButton>
      </div>
    </GlassCard>
  );
}

/** En bonus på oversikten: hvor langt man er kommet, og hva som gjenstår, synes alltid. Alt som teller, foldes ut. */
function Package({ of: p, box, open, onToggle, blocked, rounds, active, fresh, onScan, onQuiz, onMonth, onConsent }: { of: BonusPackage; box: (el: HTMLElement | null) => void; open: boolean; onToggle: () => void; blocked: readonly BlockedDays[]; rounds: BonusRounds | null; active: boolean; fresh: (id: string) => boolean; onScan: () => void; onConsent: () => void; onQuiz: (id: string) => void; onMonth?: () => void }) {
  const t = useT();
  const s = t.live.bonus;
  const now = useNow();
  const { done, total } = progress(p);
  const all = done === total;
  const body = `bonus-${p.id}`;
  return (
    <div ref={box} className="scroll-mt-20">
      <GlassCard as="article" className="flex flex-col rounded-[26px] p-4">
        <h2 className="m-0">
          <button type="button" aria-expanded={open} aria-controls={body} onClick={onToggle} className="flex w-full items-center gap-3.5 text-left">
            <BonusRing done={done} total={total} size={66} label={fmt(s.ring, { done, total })} of={fmt(s.card.of, { n: total })} />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[20px] leading-tight font-bold">{s.kind[p.kind]}</span>
              <span className="text-[14px] leading-snug font-semibold">{togoText(p, t) || s.completed}</span>
              <span className="text-[13px] leading-snug font-medium text-sg-signal-soft empty:hidden">{[p.name && p.name !== s.kind[p.kind] ? p.name : "", now !== undefined ? leftText(p, now, t) : ""].filter(Boolean).join(" · ")}</span>
            </span>
            <IconChevronDown size={20} strokeWidth={2.2} className={`flex-none text-white/70 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </h2>
        <div id={body} hidden={!open}>
          {p.text && <p className="m-0 mt-3 text-[14px] text-muted">{p.text}</p>}
          <ul className="mt-2 flex flex-col">
            {p.steps.map((step) => <Step key={step.id} of={step} rounds={rounds} onConsent={onConsent} active={active} fresh={fresh(step.id)} onScan={onScan} onQuiz={onQuiz} onMonth={onMonth} />)}
          </ul>
          {active && p.steps.some((x) => x.status === "waiting") && <p className="m-0 mt-1 text-[13px] text-muted">{s.waitingWhy}</p>}
          {blocked.map((b) => <Blocked key={b.from + b.to + b.why} of={b} steps={p.steps} />)}
          {(p.partial || p.prize || p.badge) && (
            <ul className="mt-3 flex flex-col gap-1.5 border-t border-divider pt-3 text-[14px]">
              {p.partial && <PrizeLine got={done >= p.partial.need} gone={p.partial.gone}>{fmt(s.partial, { n: p.partial.need, total, prize: p.partial.gone ? fmt(s.gone, { prize: p.partial.prize }) : p.partial.prize })}</PrizeLine>}
              {p.prize && <PrizeLine got={all} gone={p.gone}>{fmt(s.whole, { prize: p.gone ? fmt(s.gone, { prize: p.prize }) : p.prize })}</PrizeLine>}
              {p.badge && <PrizeLine got={all}>{fmt(s.badge, { name: p.badge })}</PrizeLine>}
            </ul>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
/** Dagene klubben har sperret, sagt før man booker noe som ikke teller. */
function Blocked({ of: b, steps }: { of: BlockedDays; steps: readonly BonusStep[] }) {
  const s = useT().live.bonus;
  const day = (d: string) => formatLongDate(Date.parse(`${d}T12:00:00Z`));
  const names = b.types?.filter((x) => steps.some((st) => st.type === x || (st.type === "kurs_protime" && (x === "kurs" || x === "protime")))).map((x) => s.step[x]) ?? [];
  const what = names.length ? fmt(s.blocked.some, { what: capitalize(new Intl.ListFormat("nb-NO").format(names).toLowerCase()) }) : s.blocked.all;
  return (
    <p className="m-0 mt-2 flex items-start gap-2 rounded-[16px] bg-glass-soft px-3 py-2.5 text-[14px]">
      <IconCalendar size={17} strokeWidth={2} className="mt-px flex-none" />
      <span className="flex min-w-0 flex-col">
        <b className="font-semibold">{b.from === b.to ? day(b.from) : fmt(s.blocked.days, { from: day(b.from), to: day(b.to) })}</b>
        <span className="text-white/85">{[what, b.why].filter(Boolean).join(". ")}</span>
      </span>
    </p>
  );
}
const PrizeLine = ({ got, gone, children }: { got: boolean; gone?: boolean; children: string }) => (
  <li className={`flex items-center gap-2 ${gone ? "text-muted" : ""}`}>
    {got && !gone ? <IconCheck size={16} strokeWidth={2.6} className="flex-none text-sg-signal-soft" /> : <IconGift size={16} className="flex-none text-white/80" />}
    <span>{children}</span>
  </li>
);

function Step({ of: x, rounds, active, fresh, onScan, onQuiz, onMonth, onConsent }: { of: BonusStep; rounds: BonusRounds | null; active: boolean; onConsent: () => void; fresh: boolean; onScan: () => void; onQuiz: (id: string) => void; onMonth?: () => void }) {
  const club = useClub();
  const s = useT().live.bonus;
  const Icon = STEP_ICON[x.type];
  const done = x.status === "done";
  const action = active ? stepAction(x, club, rounds) : null;
  const label = s.go[x.type];
  const aria = fmt(s.goLabel, { action: label, name: x.name });
  const click = action?.go === "scan" ? onScan : action?.go === "quiz" ? () => onQuiz(action.quiz) : action?.go === "month" ? onMonth : action?.go === "consent" ? onConsent : undefined;
  const status = [s.status[x.status], x.need > 1 && !done ? fmt(s.count, { done: x.done, need: x.need }) : ""].filter(Boolean).join(" · ");
  return (
    <li className="flex min-h-[66px] items-center gap-3 border-b border-divider py-2.5 last:border-b-0">
      <span aria-hidden className={`grid h-10 w-10 flex-none place-items-center rounded-full ${done ? "bg-sg-signal text-sg-green-deep" : "bg-glass-soft"}`}>
        {done ? <IconCheck size={20} strokeWidth={2.8} className={fresh ? "ck-pop" : ""} /> : <Icon size={19} strokeWidth={1.9} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[15px] leading-tight font-semibold">{x.name}</b>
        {x.text && <span className="text-[13px] text-muted">{x.text}</span>}
        {active && (
          <span className={`flex items-center gap-1 text-[13px] ${done ? "text-sg-signal-soft" : x.status === "waiting" ? "font-semibold" : "text-muted"}`}>
            {x.status === "waiting" && <IconClock size={13} strokeWidth={2.2} />}
            {status}
          </span>
        )}
        {active && x.need > 1 && !done && (
          <span aria-hidden className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-white/16"><span className="block h-full rounded-full bg-sg-signal" style={{ width: `${(100 * x.done) / x.need}%` }} /></span>
        )}
        {x.prize && <span className={`text-[13px] ${x.gone ? "text-muted" : "text-sg-signal-soft"}`}>{fmt(x.gone ? s.gone : s.own, { prize: x.prize })}</span>}
      </span>
      {action?.go === "link" ? (
        <PillLink href={action.href} size="sm" className="!min-h-11" label={aria}>{label}</PillLink>
      ) : (
        click && <PillButton size="sm" className="!min-h-11" aria-label={aria} onClick={click}>{label}</PillButton>
      )}
    </li>
  );
}

/** «Mandag til fredag, kl. 08:00–15:00». Tom når premien kan brukes når som helst. */
function whenText(p: BonusPrize, t: Dictionary): string {
  const s = t.live.bonus;
  const d = p.weekdays ? [...p.weekdays].sort((a, b) => a - b) : [];
  const row = d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1]! + 1);
  const day = (n: number) => s.days[n - 1] ?? "";
  const days = !d.length || d.length === 7 ? "" : row ? fmt(s.to, { a: day(d[0]!), b: day(d.at(-1)!) }) : new Intl.ListFormat("nb-NO").format(d.map(day));
  const { from, until: to } = p;
  const time = from && to ? fmt(s.prizes.between, { from, to }) : from ? fmt(s.prizes.from, { from }) : to ? fmt(s.prizes.before, { to }) : "";
  const all = [days, time].filter(Boolean).join(", ");
  return all && fmt(s.prizes.when, { when: all });
}

function Prizes({ list }: { list: readonly BonusPrize[] }) {
  const t = useT();
  const s = t.live.bonus.prizes;
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<BonusPrize | null>(null);
  const of = (x: BonusPrize["status"]) => list.filter((p) => p.status === x);
  const [ready, used, expired] = [of("ready"), of("used"), of("expired")];
  const old = used.length + expired.length;
  const group = (title: string, prizes: BonusPrize[]) =>
    prizes.length > 0 && (
      <>
        <h3 className="m-0 mt-1 text-[14px] font-semibold text-muted">{title}</h3>
        {prizes.map((p) => <OldPrize key={p.id} of={p} />)}
      </>
    );
  return (
    <>
      <SectionHeader title={s.title} className="mt-3" />
      {ready.length === 0 && <Note>{s.none}</Note>}
      {ready.map((p) => <Prize key={p.id} of={p} onShow={() => setShown(p)} />)}
      {old > 0 && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 self-start text-[14px] font-semibold text-sg-signal-soft">{open ? s.less : fmt(s.more, { n: old })}</button>}
      {open && group(s.used, used)}
      {open && group(s.expired, expired)}
      {shown && <CouponOverlay of={shown} when={whenText(shown, t)} onClose={() => setShown(null)} />}
    </>
  );
}

function OldPrize({ of: p }: { of: BonusPrize }) {
  const s = useT().live.bonus.prizes;
  return (
    <GlassCard as="article" className="flex flex-col gap-0.5 px-4 py-3 text-white/85">
      <b className="text-[15px] font-semibold">{p.name}</b>
      <span className="text-[13px] text-muted">{p.revoked ? s.revoked : p.status === "used" ? (p.usedAt ? fmt(s.usedOn, { date: formatLongDate(p.usedAt) }) : s.used) : fmt(s.expiredOn, { date: formatLongDate(p.expiresAt) })}</span>
    </GlassCard>
  );
}

function Prize({ of: p, onShow }: { of: BonusPrize; onShow: () => void }) {
  const t = useT();
  const s = t.live.bonus.prizes;
  const when = whenText(p, t);
  return (
    <GlassCard as="article" className="flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-11 w-11 flex-none place-items-center rounded-full bg-sg-signal text-sg-green-deep"><IconGift size={22} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-[17px] leading-tight font-semibold">{p.name}</b>
          <span className="text-[13px] text-muted">{fmt(s.until, { date: formatLongDate(p.expiresAt) })}</span>
          {when && <span className="text-[13px] text-muted">{capitalize(when)}</span>}
          {p.type === "baller" && p.amount > 1 && <span className="text-[13px] text-muted">{p.left === 1 ? s.leftBall : fmt(s.leftBalls, { n: p.left })}</span>}
        </span>
      </div>
      {p.type === "baller" && p.code && (
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-divider pt-3">
          <span className="text-[13px] text-muted">{s.machine}</span>
          <b className="text-[26px] font-bold tracking-[0.12em] tabular">{p.code}</b>
        </span>
      )}
      {p.type === "simulator" && <span className="text-[13px] text-muted">{s.simulator}</span>}
      {isCoupon(p) && <PillButton variant="white" className="self-start" onClick={onShow}>{s.show}</PillButton>}
    </GlassCard>
  );
}
