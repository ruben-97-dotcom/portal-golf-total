import { expect, it } from "vitest";
import { SyntriqAccountService, type AccountApi } from "./syntriqAccount";
import { SyntriqPortalService, type KeyValue } from "./syntriqPortal";

/** En liten server med én konto, og så mange telefoner man vil. */
function world() {
  const bookings = new Map<string, { slug: string; id: string; nokkel: string }>();
  const sessions = new Set<string>();
  const log: Record<string, unknown>[] = [];
  let clubs: string[] | null = null;
  let n = 0;
  const net = { up: true };
  const profil = () => ({ navn: "Kari", epost: "k@x.no", leverandor: "google", klubber: clubs });
  const api: AccountApi = async (raw) => {
    if (!net.up) throw new Error("nett");
    const b = raw as Record<string, unknown>;
    log.push(b);
    const ok = (o: object) => ({ status: 200, body: { ok: true, ...o } });
    if (b.action === "start") return ok({ url: "https://accounts.google.com/x" });
    if (b.action === "fullfor") {
      if (!b.bevis) return { status: 400, body: { ok: false, error: "utløpt" } };
      sessions.add(`t${++n}`);
      return ok({ okt: `t${n}`, profil: profil() });
    }
    if (b.action === "loggut") return sessions.delete(b.okt as string), ok({});
    if (!sessions.has(b.okt as string)) return { status: 401, body: { ok: false, error: "Du er logget ut" } };
    if (b.action === "klubber") clubs = b.klubber as string[];
    if (b.action === "slett") sessions.clear();
    if (b.action === "synk") for (const x of b.bookinger as { slug: string; id: string; nokkel: string }[]) bookings.set(x.id, x);
    return ok({ profil: profil(), bookinger: [...bookings.values()] });
  };
  const phone = () => {
    const m = new Map<string, string>();
    const kv: KeyValue = { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
    let id = 0;
    const portal = new SyntriqPortalService(async (fn) => (fn === "public_clubkey_book_golfbil_hull" ? { ok: true, id: `b${log.length}-${++id}`, nokkel: "n" } : null), { now: () => 0 }, kv);
    const account = new SyntriqAccountService(api, portal, () => ["k", "l"], kv, () => "https://www.clubkey.no", () => true);
    portal.onBooked = () => void account.sync();
    const login = async () => (await account.start("google", "/k/logg-inn"), account.finish("kode"));
    const book = async () => (await portal.bookCart("k", "2027-01-01", "10:00", 18, { name: "Kari", phone: "1", email: "k@x.no" }), await new Promise((r) => setTimeout(r, 0)));
    return { m, portal, account, login, book, ids: () => portal.receipts("k").map((r) => r.id) };
  };
  return { phone, log, net, sessions };
}

it("bookingene følger med til en ny telefon, også de som ble gjort før innlogging", async () => {
  const w = world();
  const [a, b] = [w.phone(), w.phone()];
  await a.book();
  await a.login();
  await a.book();
  await b.login();
  expect(b.ids()).toEqual(a.ids());
  expect(a.ids()).toHaveLength(2);
  expect(b.portal.contact()).toEqual({ name: "Kari", email: "k@x.no", phone: "" });
  const last = w.log.filter((x) => x.action === "synk" && (x.bookinger as unknown[]).length);
  expect(last.map((x) => (x.bookinger as unknown[]).length)).toEqual([1, 1]);
});

it("utlogging tømmer telefonen, men mister aldri en booking som ikke er lagret i kontoen", async () => {
  const w = world();
  const a = w.phone();
  await a.login();
  await a.book();
  const [saved] = a.ids();
  w.net.up = false;
  await a.book();
  await a.account.signOut();
  expect(a.ids()).toHaveLength(1);
  expect(a.ids()).not.toContain(saved);
  expect(a.account.snapshot()).toBeNull();
  expect(a.portal.contact().name).toBe("");
});

it("utløpt økt logger ut uten å slette bookingene på telefonen", async () => {
  const w = world();
  const a = w.phone();
  await a.login();
  await a.book();
  w.sessions.clear();
  await a.account.sync();
  expect(a.account.snapshot()).toBeNull();
  expect(a.ids()).toHaveLength(1);
});

it("sletting: kontoen er borte, bookingene kan fortsatt avbestilles fra telefonen", async () => {
  const w = world();
  const a = w.phone();
  await a.login();
  await a.book();
  await a.account.remove();
  expect(a.account.snapshot()).toBeNull();
  expect(a.ids()).toHaveLength(1);
});

it("klubbvalget: spørres én gang, og «ikke medlem» er et svar", async () => {
  const w = world();
  const a = w.phone();
  expect((await a.login()).clubs).toBeNull();
  await a.account.setClubs([]);
  expect(a.account.snapshot()!.clubs).toEqual([]);
});

it("koden kan ikke brukes av en annen telefon, og bare Apple og Google åpnes", async () => {
  const w = world();
  await expect(w.phone().account.finish("kode")).rejects.toThrow();
  const kv = { get: () => null, set: () => {} };
  const evil = new SyntriqAccountService(async () => ({ status: 200, body: { ok: true, url: "https://accounts.google.com.evil.no/" } }), w.phone().portal, () => [], kv, () => "https://x", () => true);
  await expect(evil.start("google", "/k/logg-inn")).rejects.toThrow();
});

it("klubbene får forespørsel med portalens navn, og bare et bekreftet medlem gir fra seg økten", async () => {
  const sent: Record<string, unknown>[] = [];
  let medlemskap: object[] | undefined;
  let klubber: unknown = null;
  const api: AccountApi = async (raw) => {
    const b = raw as Record<string, unknown>;
    sent.push(b);
    if (b.action === "klubber") klubber = b.klubber;
    return { status: 200, body: { ok: true, okt: "o1", url: "https://accounts.google.com/x", bookinger: [], profil: { navn: "Kari", leverandor: "google", klubber, medlemskap } } };
  };
  const m = new Map<string, string>();
  const kv: KeyValue = { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
  const portal = new SyntriqPortalService(async () => null, { now: () => 0 }, kv);
  const account = new SyntriqAccountService(api, portal, () => ["a-golf", "b-golf"], kv, () => "https://x.no", () => true, (c) => ({ a: "a-golf", b: "b-golf" })[c]);
  await account.start("google", "/a/logg-inn");
  await account.finish("kode");
  await account.setClubs(["a", "annen"]);
  expect(sent.at(-1)).toMatchObject({ action: "klubber", klubber: ["a", "annen"], portal: ["a-golf"] });
  const clubCalls = () => sent.filter((x) => x.action === "klubber").length;
  await account.sync();
  expect(clubCalls()).toBe(1); // portalen kjenner ikke til forespørslene ennå
  medlemskap = [];
  await account.sync();
  await account.sync();
  expect(clubCalls()).toBe(2); // sendt på nytt, men bare én gang
  medlemskap = [{ klubb: "a-golf", status: "venter" }];
  await account.sync();
  expect(account.memberKey("a-golf")).toBeUndefined();
  medlemskap = [{ klubb: "a-golf", status: "bekreftet" }];
  await account.sync();
  expect([account.memberKey("a-golf"), account.memberKey("b-golf")]).toEqual(["o1", undefined]);
});

it("TrackMan-tallene følger kontoen: det nyeste gjelder, og utlogging tar dem bort fra telefonen", async () => {
  let server: { koller: unknown; endret: number } | null = null;
  let up = true;
  const api: AccountApi = async (raw) => {
    const b = raw as Record<string, unknown>;
    const ok = (o: object) => ({ status: 200, body: { ok: true, ...o } });
    if (b.action === "start") return ok({ url: "https://accounts.google.com/x" });
    if (b.action === "fullfor") return ok({ okt: "o1", profil: { navn: "Kari", leverandor: "google" } });
    if (b.action === "trackman") {
      if (!up) return { status: 400, body: { ok: false, error: "Ukjent handling" } };
      const at = b.endret as number | undefined;
      if (at && (!server || server.endret < at)) server = { koller: b.koller, endret: at };
      return ok(server ?? { koller: null, endret: null });
    }
    return ok({ profil: { navn: "Kari", leverandor: "google" }, bookinger: [] });
  };
  const phone = () => {
    const m = new Map<string, string>();
    const kv: KeyValue = { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
    const account = new SyntriqAccountService(api, new SyntriqPortalService(async () => null, { now: () => 0 }, kv), () => ["k"], kv, () => "https://x", () => true);
    const p = { data: null as { bag: Record<string, { carry: number }>; at: number } | null, account };
    account.numbers = { read: () => p.data, write: (d) => void (p.data = d) };
    return p;
  };
  const login = async (p: ReturnType<typeof phone>) => (await p.account.start("google", "/k/logg-inn"), p.account.finish("kode"));
  const [a, b] = [phone(), phone()];
  a.data = { bag: { D: { carry: 230 } }, at: 10 };
  await login(a);
  await login(b);
  expect(b.data).toEqual(a.data);
  b.data = { bag: { D: { carry: 240 } }, at: 20 };
  await b.account.sync();
  await a.account.sync();
  expect(a.data).toEqual({ bag: { D: { carry: 240 } }, at: 20 });
  // Serveren kjenner ikke tallene ennå, eller er nede: de mistes ikke ved utlogging.
  up = false;
  a.data = { bag: { D: { carry: 250 } }, at: 30 };
  await a.account.signOut();
  expect(a.data.at).toBe(30);
  up = true;
  await b.account.signOut();
  expect(b.data).toBeNull();
});

it("Face ID og fingeravtrykk: slås på når man er logget inn, og logger inn igjen uten Google", async () => {
  const m = new Map<string, string>();
  const kv: KeyValue = { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
  const log: Record<string, unknown>[] = [];
  const profil = { navn: "Kari", epost: "k@x.no", leverandor: "google", klubber: [] };
  const api: AccountApi = async (raw) => {
    const b = raw as Record<string, unknown>;
    log.push(b);
    const more = { status: { passnokkel: true, leverandorer: [] }, start: { url: "https://accounts.google.com/x" }, fullfor: { okt: "t1", profil }, passnokkel_inn: { okt: "t2", profil }, passnokkel_start: { utfordring: "u", rp: "clubkey.no", konto: "id", navn: "k@x.no", nokler: [] }, synk: { profil, bookinger: [] } }[b.action as string];
    return { status: 200, body: { ok: true, ...more } };
  };
  let closed = false;
  const answer = async () => {
    if (closed) throw Object.assign(new Error(), { name: "NotAllowedError" });
    return { id: "n" };
  };
  const portal = new SyntriqPortalService(async () => null, { now: () => 0 }, kv);
  const account = new SyntriqAccountService(api, portal, () => [], kv, () => "https://www.clubkey.no", () => true, undefined, { available: async () => true, create: answer, get: answer });
  expect(await account.quickLogin()).toEqual({ ready: true, known: false });
  expect(await account.addQuickLogin()).toBe(false); // ikke logget inn
  await account.start("google", "/k/logg-inn");
  await account.finish("kode");
  closed = true;
  expect(await account.addQuickLogin()).toBe(false);
  expect((await account.quickLogin()).known).toBe(false);
  closed = false;
  expect(await account.addQuickLogin()).toBe(true);
  expect(log.at(-1)).toEqual({ action: "passnokkel_ny", okt: "t1", id: "n" });
  await account.signOut();
  expect(account.snapshot()).toBeNull();
  expect((await account.quickLogin()).known).toBe(true);
  expect((await account.quickSignIn())!.name).toBe("Kari");
  expect(account.sessionId()).toBe("t2");
  await account.remove();
  expect((await account.quickLogin()).known).toBe(false);
});
