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
