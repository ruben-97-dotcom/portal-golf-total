import { expect, it } from "vitest";
import { SyntriqBonusService, SyntriqCheckInScreenService, type BonusAccount } from "./syntriqBonus";

const svar = (o: object = {}) => ({ ok: true, aktiv: true, medlem: true, med: false, merker: [], premier: [], pakker: [], ...o });

function world() {
  const calls: string[] = [];
  let who: string | undefined = "kari";
  let cb = () => {};
  let now = 1_000_000;
  let answer: (slug: string, action: string) => unknown = () => svar();
  const account: BonusAccount = {
    subscribe: (f) => ((cb = f), () => {}),
    sync: async () => void calls.push("synk"),
    sessionId: () => who,
    bonus: async (slug, action) => (calls.push(`${slug}:${action}`), answer(slug, action)),
  };
  const s = new SyntriqBonusService(account, { now: () => now });
  return { s, calls, login: (x?: string) => ((who = x), cb()), later: (ms: number) => (now += ms), reply: (f: typeof answer) => (answer = f) };
}

it("synker bookingene først, spør én gang, og venter et minutt før den spør igjen", async () => {
  const w = world();
  await Promise.all([w.s.load("k"), w.s.load("k")]);
  await w.s.load("k");
  expect(w.calls).toEqual(["synk", "k:hent"]);
  expect(w.s.snapshot("k")).toMatchObject({ state: "ready", data: { member: true } });
  expect(w.s.snapshot("k")).toBe(w.s.snapshot("k"));
  w.later(61_000);
  await w.s.load("k");
  w.s.expire();
  await w.s.load("k");
  await w.s.load("k", true);
  expect(w.calls.filter((c) => c === "k:hent")).toHaveLength(4);
});

it("uten konto spørres det aldri, og den neste som logger inn ser ikke den forrige", async () => {
  const w = world();
  await w.s.load("k");
  w.login(undefined);
  expect(w.s.snapshot("k")).toEqual({ state: "off" });
  const before = w.calls.length;
  await w.s.load("k");
  expect(w.calls).toHaveLength(before);
  w.login("ola");
  expect(w.s.snapshot("k")).toBeUndefined();
});

it("et svar som kommer etter utlogging, vises ikke", async () => {
  const w = world();
  let slipp = (_: unknown) => {};
  w.reply(() => new Promise((r) => (slipp = r)));
  const p = w.s.load("k");
  await new Promise((r) => setTimeout(r, 0));
  w.login("ola");
  slipp(svar({ med: true }));
  await p;
  expect(w.s.snapshot("k")).toBeUndefined();
});

it("klubber holdes adskilt, av er av, og uten nett beholdes det som alt vises", async () => {
  const w = world();
  w.reply((slug) => (slug === "k" ? svar({ med: true }) : { ok: true, aktiv: false }));
  await Promise.all([w.s.load("k"), w.s.load("l")]);
  expect([w.s.snapshot("k")!.state, w.s.snapshot("l")!.state]).toEqual(["ready", "off"]);
  w.reply(() => Promise.reject(new Error("nett")));
  await w.s.load("k", true);
  expect(w.s.snapshot("k")!.state).toBe("ready");
  await w.s.load("m");
  expect(w.s.snapshot("m")).toEqual({ state: "error" });
  await expect(w.s.join("k")).rejects.toThrow();
});

it("innsjekk henter framgangen på nytt bare når den telte", async () => {
  const w = world();
  w.reply((_, a) => (a === "innsjekk" ? { ok: true, ny: true } : svar()));
  expect(await w.s.checkIn("k", "x")).toBe("new");
  expect(w.calls).toEqual(["k:innsjekk", "k:hent"]);
  w.reply(() => ({ ok: false, feil: "gammel" }));
  expect(await w.s.checkIn("k", "x")).toBe("old");
  expect(w.calls).toHaveLength(3);
});

it("kupongen flyttes i lista når den er utlevert, og feil på nettet er ikke «brukt»", async () => {
  const w = world();
  const kode = `ck1:${"a".repeat(32)}:${"0".repeat(20)}`;
  w.reply(() => ({ ok: true, status: "tilgjengelig", kode, sekunder: 30 }));
  expect(await w.s.coupon("k", "x")).toEqual({ code: kode, seconds: 30 });
  expect(w.calls).toEqual(["k:kupong"]);
  w.reply((_, a) => (a === "kupong" ? { ok: true, status: "brukt" } : svar()));
  expect(await w.s.coupon("k", "x")).toBe("used");
  expect(w.calls).toEqual(["k:kupong", "k:kupong", "k:hent"]);
  w.reply(() => null);
  await expect(w.s.coupon("k", "x")).rejects.toThrow();
});

it("skjermen beholder nøkkelen uten nett, og slipper den når klubben kobler fra", async () => {
  const m = new Map<string, string>();
  let reply: unknown = { ok: true, nokkel: "hemmelig" };
  const s = new SyntriqCheckInScreenService(async () => reply, { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
  await s.pair("ABCD2345");
  expect(s.paired()).toBe(true);
  reply = null;
  await expect(s.load()).rejects.toThrow();
  expect(s.paired()).toBe(true);
  reply = { ok: false, ukjent: true };
  expect(await s.load()).toBeNull();
  expect(s.paired()).toBe(false);
  reply = { ok: false, error: "Koden er feil" };
  await expect(s.pair("x")).rejects.toThrow("Koden er feil");
});
