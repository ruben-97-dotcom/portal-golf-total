import { expect, it, vi } from "vitest";
import type { TimeResource } from "@/lib/domain/portal";
import { SyntriqWalletService, type WalletAccount } from "./syntriqWallet";

const WALLET = { paa: true, maskin: true, poster: [{ id: "1", kilde: "pakke", type: "simulator", navn: "Vinter", antall: 60, rest: 60, utloper: "2027-06-01T00:00:00Z" }] };
function setup(reply: (action: string, data?: object) => unknown = () => WALLET) {
  let [okt, now] = ["a" as string | undefined, 1_000_000];
  const subs = new Set<() => void>();
  const wallet = vi.fn(async (_slug: string, action: string, data?: object) => reply(action, data));
  const account: WalletAccount = { subscribe: (cb) => (subs.add(cb), () => subs.delete(cb)), sessionId: () => okt, wallet };
  const paymentStatus = vi.fn(async (_id: string) => ({}));
  const s = new SyntriqWalletService(account, { keyOf: (_, id) => `nokkel-${id}`, paymentStatus }, { now: () => now });
  return { s, wallet, paymentStatus, login: (o?: string) => ((okt = o), subs.forEach((c) => c())), wait: (ms: number) => (now += ms) };
}
const sim: TimeResource = { id: "sim", title: "Simulator 1", kind: "simulator", priceNok: 250, openMin: 0, closeMin: 1440, slotMin: 60, busy: [] };

it("hentes én gang i minuttet, og på nytt når noe er booket", async () => {
  const { s, wallet, wait } = setup();
  expect(s.snapshot("k")).toBeUndefined();
  await s.load("k");
  await s.load("k");
  expect(wallet).toHaveBeenCalledTimes(1);
  expect(s.snapshot("k")).toMatchObject({ state: "ready", data: { items: [{ left: 60 }] } });
  s.expire();
  await s.load("k");
  wait(61_000);
  await s.load("k");
  expect(wallet).toHaveBeenCalledTimes(3);
});
it("uten konto spørres det ikke, og ved bytte av konto er den forrige lommeboka borte", async () => {
  const { s, wallet, login } = setup();
  await s.load("k");
  login(undefined);
  expect(s.snapshot("k")).toEqual({ state: "off" });
  await s.load("k");
  expect(wallet).toHaveBeenCalledTimes(1);
  login("b");
  expect(s.snapshot("k")).toBeUndefined();
});
it("svaret til en som har logget ut, vises aldri for den neste", async () => {
  let done = (_: unknown) => {};
  const { s, login } = setup(() => new Promise((r) => (done = r)));
  const loading = s.load("k");
  login("b");
  done(WALLET);
  await loading;
  expect(s.snapshot("k")).toBeUndefined();
});
it("uten nett: feil første gang, ellers blir det man så, stående", async () => {
  let down = true;
  const { s } = setup(() => (down ? Promise.reject(new Error()) : WALLET));
  await s.load("k");
  expect(s.snapshot("k")).toEqual({ state: "error" });
  down = false;
  await s.load("k");
  down = true;
  await s.load("k", true);
  expect(s.snapshot("k")?.state).toBe("ready");
});
it("sender tiden i norsk tid, og nøkkelen til bookingen", async () => {
  const { s, wallet } = setup((a) => (a === "tilgode_tid" ? { nok: true, har: 60, trengs: 60 } : a === "tilgode_betal" ? { ok: true } : WALLET));
  expect(await s.fits("k", sim, "2027-07-01", 600)).toEqual({ enough: true, have: 60, need: 60 });
  expect(wallet).toHaveBeenLastCalledWith("k", "tilgode_tid", { post: "sim", starter: "2027-07-01T08:00:00.000Z", slutter: "2027-07-01T09:00:00.000Z" });
  await s.pay("k", "b1");
  expect(wallet).toHaveBeenCalledWith("k", "tilgode_betal", { bestilling: "b1", nokkel: "nokkel-b1" });
});
it("et nei når man betaler, blir aldri til betalt", async () => {
  await expect(setup(() => null).s.pay("k", "b1")).rejects.toThrow();
  await expect(setup(() => ({})).s.bucket("k", "p")).rejects.toThrow();
});
it("koden til bøtta, og lommeboka oppdateres med en gang", async () => {
  const { s, wallet } = setup((a) => (a === "tilgode_botte" ? { ok: true, kode: "123456", produkt_id: "p", botte: "Liten", baller: 50, utloper: "2027-01-02T00:00:00Z" } : WALLET));
  expect((await s.bucket("k", "p")).code).toBe("123456");
  expect(wallet.mock.calls.map((c) => c[1])).toEqual(["tilgode_botte", "lommebok"]);
});

it("penger tilbake: beløpet man så sendes med, og Stripe spørres bare når klubben ikke må svare", async () => {
  let straks = false;
  const { s, wallet, paymentStatus } = setup((a, d) => (a !== "pakke_refusjon" ? WALLET : (d as { gjor: string }).gjor === "se" ? { ok: true, belop_ore: 79200, pris_ore: 99000, innhold: [], straks } : { ok: true, betaling: straks ? "b1" : null }));
  expect(await s.refundQuote("k", "1")).toMatchObject({ amountNok: 792, priceNok: 990, instant: false });
  await s.askRefund("k", "1", 792);
  expect(wallet).toHaveBeenCalledWith("k", "pakke_refusjon", { kjop: "1", gjor: "be", belop_ore: 79200 });
  expect(paymentStatus).not.toHaveBeenCalled();
  straks = true;
  paymentStatus.mockRejectedValueOnce(new Error());
  await s.askRefund("k", "1", 792);
  expect(paymentStatus).toHaveBeenCalledWith("b1");
  expect(wallet.mock.lastCall?.[1]).toBe("lommebok");
});
it("et nei er aldri et ja, og lommeboka hentes på nytt", async () => {
  const { s, wallet } = setup((a) => (a === "pakke_refusjon" ? null : WALLET));
  await expect(s.refundQuote("k", "1")).rejects.toThrow();
  await expect(s.askRefund("k", "1", 1)).rejects.toThrow();
  await expect(s.withdrawRefund("k", "1")).rejects.toThrow();
  expect(wallet.mock.lastCall?.[1]).toBe("lommebok");
});
