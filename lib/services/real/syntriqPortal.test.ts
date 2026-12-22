import { expect, it } from "vitest";
import type { Rpc } from "./syntriqClient";
import { SyntriqPortalService } from "./syntriqPortal";

const REPLY: Record<string, unknown> = {
  public_get_golf_modul: { aktiv: true, poster: [{ id: "a", type: "ressurs", tittel: "Sim", data: { slag: "simulator", paamelding: true, apner: "08:00", stenger: "20:00", slot_min: 60 } }] },
  public_get_buggy_availability: { enabled: true, price: 375, slots: [] },
  public_get_courses: [{ id: "1", title: "VTG", status: "open", date_start: "2027-05-01" }],
};

it("appen følger bryteren i admin-portalen", async () => {
  const run = async (aktiv: boolean) => {
    const rpc: Rpc = async (fn) => (fn === "public_clubkey_klubb" ? { ok: true, aktiv } : REPLY[fn]);
    const s = new SyntriqPortalService(rpc, { now: () => Date.parse("2026-12-21T12:00:00Z") }, { get: () => null, set: () => {} });
    return [(await s.times("k", "simulator")).length, (await s.carts("k", "2027-05-01")) !== null, (await s.courses("k")).length];
  };
  expect(await run(true)).toEqual([1, true, 1]);
  expect(await run(false)).toEqual([0, false, 0]);
});

it("mine bookinger: sier fra når klubben har slått av appen, og skiller det fra dårlig nett", async () => {
  const make = (aktiv: boolean) =>
    new SyntriqPortalService(async (fn) => (fn === "public_clubkey_klubb" ? { ok: true, aktiv } : { ok: false }), { now: () => 0 }, { get: () => '[{"id":"1","nokkel":"x"}]', set: () => {} });
  expect(await make(false).mine("k")).toBeNull();
  await expect(make(true).mine("k")).rejects.toThrow();
});

it("betaling: husker nøkkelen, åpner bare Stripe, og avbestiller betalte bookinger med refusjon", async () => {
  const store = new Map<string, string>();
  const sent: Record<string, unknown>[] = [];
  let url = "https://checkout.stripe.com/c/1";
  const rpc = async (fn: string) => (fn === "public_clubkey_avbestill" ? (sent.push({ fn }), { ok: true }) : null);
  const pay = async (body: object) => (sent.push(body as Record<string, unknown>), { ok: true, status: "venter", url, betaling_id: "p1", id: "b1", nokkel: "hemmelig" });
  const portal = new SyntriqPortalService(rpc, { now: () => 0 }, { get: (k) => store.get(k) ?? null, set: (k, v) => void store.set(k, v) }, pay, () => "https://www.clubkey.no");

  expect(await portal.payBalls("k", "prod", "/k/betaling")).toEqual({ id: "p1", url });
  await portal.pay("k", "b1", "/k/betaling");
  expect(sent[1]).toEqual({ action: "start", slug: "k", bestilling: "b1", nokkel: "hemmelig", retur: "https://www.clubkey.no/k/betaling" });

  const booking = { id: "b1", type: "tid", title: "", startsAt: 1, endsAt: 2, priceNok: 1, status: "bekreftet", code: null, payment: "betalt", canPay: false, order: null } as const;
  await portal.cancel("k", booking);
  expect(sent[2]).toMatchObject({ action: "avbestill", bestilling: "b1", nokkel: "hemmelig" });
  await portal.cancel("k", { ...booking, payment: null });
  expect(sent[3]).toEqual({ fn: "public_clubkey_avbestill" });

  url = "https://evil.no/";
  await expect(portal.pay("k", "b1", "/k/betaling")).rejects.toThrow();
});
