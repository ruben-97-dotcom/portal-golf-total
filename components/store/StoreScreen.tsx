"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { PillButton } from "@/components/ui/PillButton";
import { chime, NEW_ORDER, ORDER_READY, unlockSound } from "@/lib/chime";
import { BookingRejected } from "@/lib/domain/portal";
import { seenKey, storeBoard, unseen, type StoreAction, type StoreFeed, type StoreOrder } from "@/lib/domain/storeScreen";
import { capitalize } from "@/lib/format";
import { useHydrated, useNow } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { NumberBoard } from "./NumberBoard";
import { OrderTicket } from "./OrderTicket";

const POLL_MS = 5_000;
/** En ny bestilling piper til noen har trykket på den. */
const NAG_MS = 20_000;

/** Skjermen i kjøkkenet, i proshopen eller for kundene. Hva den viser, bestemmes i kundeportalen (Butikk → Skjermer). */
export function StoreScreen() {
  const hydrated = useHydrated();
  const [paired, setPaired] = useState<boolean>();
  useEffect(() => setPaired(getServices().storeScreen.paired()), []);
  if (!hydrated || paired === undefined) return <div className="min-h-dvh bg-bg" />;
  return paired ? <Screen onUnpaired={() => setPaired(false)} /> : <Pairing onPaired={() => setPaired(true)} />;
}

function Pairing({ onPaired }: { onPaired: () => void }) {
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
      await getServices().storeScreen.pair(code);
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
        <h1 className="m-0 text-[34px] font-bold">{s.pairTitle}</h1>
        <p className="m-0 text-[16px] text-muted">{s.pairText}</p>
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

function Screen({ onUnpaired }: { onUnpaired: () => void }) {
  const s = useT().store;
  const now = useNow();
  const [feed, setFeed] = useState<StoreFeed>();
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const [sound, setSound] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const run = useRef(0);
  const acting = useRef(false);
  const readyIds = useRef<Set<string> | null>(null);

  /** Et gammelt svar kan aldri overskrive det som skjedde etterpå. */
  const take = useCallback(
    async (load: () => Promise<StoreFeed | null>) => {
      const id = ++run.current;
      try {
        const got = await load();
        if (id !== run.current) return;
        if (!got) return onUnpaired();
        setFeed(got);
        setOffline(false);
        setError(null);
      } catch (e) {
        if (id !== run.current) return;
        if (e instanceof BookingRejected) setError(e.message);
        else setOffline(true);
      }
    },
    [onUnpaired],
  );

  useEffect(() => {
    const screen = getServices().storeScreen;
    let timer: ReturnType<typeof setTimeout>;
    let on = true;
    const loop = async () => {
      if (!acting.current) await take(() => screen.load());
      if (on) timer = setTimeout(loop, POLL_MS);
    };
    void loop();
    return () => {
      on = false;
      clearTimeout(timer);
      run.current++;
    };
  }, [take]);

  // Lyden slippes først til når noen har trykket på skjermen. Skjermen skal heller ikke slukke av seg selv.
  useEffect(() => {
    void unlockSound().then(setSound);
    const lock = () => {
      if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").catch(() => {});
    };
    lock();
    document.addEventListener("visibilitychange", lock);
    return () => document.removeEventListener("visibilitychange", lock);
  }, []);

  const board = feed && now !== undefined ? storeBoard(feed, now) : null;
  const fresh = feed && board && feed.station !== "tavle" ? unseen(board.now, feed.station, seen) : [];
  const freshKey = fresh.map((o) => seenKey(o, feed!.station)).join();
  useEffect(() => {
    if (!freshKey) return;
    chime(NEW_ORDER);
    const timer = setInterval(() => chime(NEW_ORDER), NAG_MS);
    return () => clearInterval(timer);
  }, [freshKey, sound]);

  // Tavla: en lyd når et nytt nummer er klart (ikke for dem som alt sto der da skjermen startet).
  useEffect(() => {
    if (feed?.station !== "tavle") return;
    const ids = new Set(feed.orders.filter((o) => o.ready).map((o) => o.id));
    if (readyIds.current && [...ids].some((id) => !readyIds.current!.has(id))) chime(ORDER_READY);
    readyIds.current = ids;
  }, [feed]);

  async function act(o: StoreOrder, action: StoreAction, line?: string) {
    if (acting.current) return;
    acting.current = true;
    setBusy(o.id);
    setSeen((x) => new Set(x).add(feed ? seenKey(o, feed.station) : o.id));
    await take(() => getServices().storeScreen.act(o.id, action, line));
    acting.current = false;
    setBusy(null);
  }

  if (!feed || !board || now === undefined) {
    return <main className="grid min-h-dvh place-items-center bg-bg font-sans text-[18px] text-muted">{offline ? s.offline : ""}</main>;
  }
  const column = (title: string, orders: StoreOrder[], empty?: string) =>
    (orders.length > 0 || empty) && (
      <section className="flex flex-col gap-3">
        <h2 className="m-0 flex items-baseline gap-2 text-[22px] font-semibold">
          {title}
          {orders.length > 0 && <span className="text-[18px] font-bold text-sg-signal-soft tabular">{orders.length}</span>}
        </h2>
        {orders.length === 0 ? (
          <p className="glass m-0 rounded-[22px] p-6 text-[18px] text-muted">{empty}</p>
        ) : (
          <div className="grid items-start gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 310px), 1fr))" }}>
            {orders.map((o) => (
              <OrderTicket key={o.id} order={o} station={feed.station} names={feed.names} now={now} fresh={fresh.includes(o)} busy={busy === o.id} onSeen={() => setSeen((x) => (x.has(seenKey(o, feed.station)) ? x : new Set(x).add(seenKey(o, feed.station))))} onAct={(a, l) => act(o, a, l)} />
            ))}
          </div>
        )}
      </section>
    );

  return (
    <main className="flex min-h-dvh flex-col gap-5 bg-bg p-4 font-sans text-text sm:p-6">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <ClubkeyLogo variant="negativ" />
        <h1 className="m-0 min-w-0 flex-1 text-[22px] font-semibold">
          {feed.station === "kjokken" || feed.station === "proshop" ? capitalize(feed.names[feed.station]) : s.station[feed.station]} <span className="font-normal text-muted">· {feed.club}</span>
        </h1>
        {!sound && <PillButton size="md" onClick={() => void unlockSound().then(setSound)}>{s.soundOn}</PillButton>}
      </header>
      {(offline || error) && <p role="alert" className="m-0 rounded-[18px] border border-warn/55 bg-white/10 px-4 py-3 text-[17px] font-semibold">{error ?? s.offline}</p>}
      {feed.station === "tavle" ? (
        <NumberBoard preparing={board.now} ready={board.ready} pickupPlace={feed.pickupPlace} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-6">
            {column(s.now, board.now, s.noneNow)}
            {column(s.waiting, board.waiting)}
            {column(s.later, board.later)}
          </div>
          {column(s.readyTitle, board.ready, s.noneReady)}
        </div>
      )}
    </main>
  );
}
