import { expect, it } from "vitest";
import type { Rpc } from "./syntriqClient";
import { loadToday } from "./syntriqToday";

it("viser ekte ledige tider på forsiden, og ingenting når bryteren er av", async () => {
  const rpc = (aktiv: boolean): Rpc => async (fn) =>
    ({
      public_clubkey_klubb: { ok: true, aktiv },
      public_get_golf_modul: { aktiv: true, poster: [{ id: "a", type: "ressurs", data: { slag: "simulator", paamelding: true, apner: "08:00", stenger: "20:00", slot_min: 60 }, opptatt: [{ starter: "2027-06-01T10:00:00Z", slutter: "2027-06-01T11:00:00Z" }] }] },
      public_clubkey_golfbil: { enabled: true, valg: [{ hull: 18, slots: [{ start: "09:00", end: "14:00", free: 2 }, { start: "15:00", end: "20:00", free: 1 }] }, { hull: 9, slots: [{ start: "12:00", free: 0 }, { start: "14:00", end: "16:30", free: 1 }] }] },
      public_get_courses: [{ id: "1", status: "open", date_start: "2027-06-05", capacity: 8, enrolled: 1 }],
    })[fn];
  const now = Date.parse("2027-06-01T09:30:00Z"); // 11:30 norsk tid
  expect((await loadToday(rpc(true), "k", now)).modules).toEqual({
    simulator: { kind: "freeFrom", at: Date.parse("2027-06-01T11:00:00Z") },
    golfbil: { kind: "freeFrom", at: Date.parse("2027-06-01T12:00:00Z") },
    kurs: { kind: "seatsLeft", count: 7 },
  });
  expect((await loadToday(rpc(false), "k", now)).modules).toEqual({});
});
