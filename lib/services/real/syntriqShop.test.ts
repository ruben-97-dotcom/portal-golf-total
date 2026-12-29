import { expect, it } from "vitest";
import { PortalUnavailable } from "./syntriqClient";
import { SyntriqPortalService } from "./syntriqPortal";
import { SyntriqStoreScreenService } from "./syntriqStoreScreen";

const memory = () => {
  const m = new Map<string, string>();
  return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) };
};
const contact = { name: "Kari", phone: "40000000", email: "k@b.no" };
const order = { lines: [{ id: "v1", qty: 2 }], totalNok: 199.9, occasion: "naa", pickupAt: null, place: "clubkey" } as const;
const clock = { now: () => 0 };

it("butikken er stengt til portalen har den, men dårlig nett er en feil", async () => {
  const shop = (message: string) => new SyntriqPortalService(async () => Promise.reject(new PortalUnavailable(message)), clock, memory()).shop("k");
  expect((await shop("public_clubkey_butikk: 404")).open).toBe(false);
  await expect(shop("public_clubkey_butikk: 500")).rejects.toThrow();
});

it("kjøp: husker nøkkelen også når betalingen ikke lar seg åpne, og gir varene fra seg", async () => {
  const sent: Record<string, unknown>[] = [];
  let reply: Record<string, unknown> = { ok: false, error: "Betalingen kunne ikke åpnes.", id: "b1", nokkel: "n1" };
  let told = 0;
  const portal = new SyntriqPortalService(async () => null, clock, memory(), async (b) => (sent.push(b as Record<string, unknown>), reply), () => "https://x.no");
  portal.subscribe(() => told++);
  await expect(portal.payShop("k", order, contact, "/k/betaling")).rejects.toThrow("Betalingen kunne ikke åpnes.");
  expect(sent[0]).toMatchObject({ action: "butikk", linjer: [{ id: "v1", antall: 2 }], belop_ore: 19990, anledning: "naa", hentes: null, retur: "https://x.no/k/betaling" });
  expect(told).toBe(1);
  expect(sent[0]!.okt).toBeUndefined();
  reply = { ok: true, status: "avbrutt" };
  expect(await portal.releaseShop("k", "b1")).toBe("avbrutt");
  expect(sent[1]).toEqual({ action: "avbryt", slug: "k", bestilling: "b1", nokkel: "n1" });
  expect(await portal.releaseShop("k", "ukjent")).toBeNull();
  expect(sent).toHaveLength(2);
});

it("skjermen: glemmer nøkkelen bare når klubben har koblet den fra", async () => {
  let reply: () => Promise<unknown> = async () => ({ ok: true, nokkel: "hemmelig" });
  const screen = new SyntriqStoreScreenService(() => reply(), memory());
  expect(screen.paired()).toBe(false);
  await screen.pair("ABCD2345");
  expect(screen.paired()).toBe(true);
  reply = () => Promise.reject(new PortalUnavailable("nett"));
  await expect(screen.load()).rejects.toThrow();
  expect(screen.paired()).toBe(true);
  reply = async () => ({ ok: true, stasjon: "kjokken", ordre: [] });
  expect((await screen.act("o", "ferdig"))?.station).toBe("kjokken");
  reply = async () => ({ ok: false, ukjent: true });
  expect(await screen.load()).toBeNull();
  expect(screen.paired()).toBe(false);
});

it("økten følger bare med når klubben har bekreftet medlemskapet, og aldri til andre kall", async () => {
  const calls: { fn: string; args: object }[] = [];
  const portal = new SyntriqPortalService(async (fn, args) => (calls.push({ fn, args }), { ok: true, id: "b1", nokkel: "n1" }), clock, memory());
  portal.memberKey = (slug) => (slug === "k" ? "okt" : undefined);
  await portal.orderShop("k", order, contact);
  await portal.orderShop("l", order, contact);
  await portal.bookCart("k", "2027-01-01", "10:00", 9, contact);
  expect(calls.map((c) => [c.fn, "p_okt" in c.args])).toEqual([["public_clubkey_butikk_bestill", true], ["public_clubkey_butikk_bestill", false], ["public_clubkey_book_golfbil_hull", false]]);
});

it("pakker: økten følger bare med når medlemskapet er bekreftet, og nøkkelen huskes", async () => {
  const sent: Record<string, unknown>[] = [];
  const store = memory();
  const portal = new SyntriqPortalService(async () => null, clock, store, async (b) => (sent.push(b as Record<string, unknown>), { ok: true, id: "b1", nokkel: "n1", betaling_id: "p1", status: "venter", url: "https://checkout.stripe.com/x" }), () => "https://x.no");
  portal.memberKey = (slug) => (slug === "k" ? "okt" : undefined);
  const pack = { id: "p", priceNok: 990, version: "v1" };
  expect(await portal.payPackage("k", pack, true, "/k/betaling")).toEqual({ id: "p1", url: "https://checkout.stripe.com/x", embedded: null });
  expect(sent[0]).toEqual({ action: "pakke", slug: "k", pakke: "p", belop_ore: 99000, versjon: "v1", straks: true, okt: "okt", retur: "https://x.no/k/betaling" });
  expect(portal.receipts("k")).toEqual([{ id: "b1", nokkel: "n1" }]);
  await portal.payPackage("l", pack, false, "/l/betaling");
  expect(sent[1]!.okt).toBeUndefined();
  expect(sent[1]!.straks).toBe(false);
});
