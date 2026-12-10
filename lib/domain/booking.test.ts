import { describe, expect, it } from "vitest";
import { addDays, canAddExtras, clockMin, extrasDeadline, lessonFits, lessonStarts, daysBetween, lastBookableDay, monthGrid, slotFits, startHours } from "./booking";

describe("kalenderen", () => {
  it("teller kalenderdager, også over månedsskifte og sommertid", () => {
    expect(daysBetween(new Date(2026, 11, 10, 23, 30), new Date(2026, 11, 11, 0, 5))).toBe(1);
    expect(daysBetween(new Date(2026, 11, 31), new Date(2027, 0, 1))).toBe(1);
    expect(daysBetween(new Date(2027, 2, 27), new Date(2027, 2, 29))).toBe(2); // sommertid 28. mars
    expect(addDays(new Date(2026, 11, 30, 15), 3)).toEqual(new Date(2027, 0, 2));
  });

  it("kan booke ut neste måned", () => {
    expect(lastBookableDay(new Date(2026, 11, 10))).toEqual(new Date(2027, 0, 31));
    expect(lastBookableDay(new Date(2026, 0, 31))).toEqual(new Date(2026, 1, 28));
  });

  it("viser måneden med mandag først", () => {
    const dec = monthGrid(2026, 11); // 1. desember 2026 er en tirsdag
    expect(dec[0]![0]).toBeNull();
    expect(dec[0]![1]).toEqual(new Date(2026, 11, 1));
    expect(dec.every((w) => w.length === 7)).toBe(true);
    expect(dec.flat().filter(Boolean)).toHaveLength(31);
  });
});

describe("starttider", () => {
  it("06–23 gir starttider fra 06 til 22", () => {
    const h = startHours(6, 23);
    expect(h[0]).toBe(6);
    expect(h.at(-1)).toBe(22);
    expect(h).toHaveLength(17);
  });

  it("en booking må få plass i ledige timer og før stenging", () => {
    const free = [6, 7, 9, 21, 22];
    expect(slotFits(free, 6, 120, 23)).toBe(true);
    expect(slotFits(free, 7, 120, 23)).toBe(false); // 08 er opptatt
    expect(slotFits(free, 22, 60, 23)).toBe(true);
    expect(slotFits(free, 22, 90, 23)).toBe(false); // slutter etter stenging
    expect(slotFits(free, 9, 30, 23)).toBe(true);
    expect(slotFits(free, 6, 60, 23, 7)).toBe(false); // timen har begynt
  });
});

describe("protimer", () => {
  it("lager starttider hver halvtime", () => {
    expect(lessonStarts(9 * 60, 11 * 60)).toEqual([540, 570, 600, 630]);
    expect(clockMin(570)).toBe("09:30");
  });

  it("en time går bare når den er ledig hele veien og slutter før stenging", () => {
    const busy = [[600, 660]] as const; // 10:00–11:00 opptatt
    expect(lessonFits(busy, 540, 30, 1140)).toBe(true);
    expect(lessonFits(busy, 570, 30, 1140)).toBe(true); // 09:30–10:00 rett før
    expect(lessonFits(busy, 570, 60, 1140)).toBe(false); // 09:30–10:30 kolliderer
    expect(lessonFits(busy, 660, 50, 1140)).toBe(true); // rett etter
    expect(lessonFits(busy, 1110, 60, 1140)).toBe(false); // slutter etter stenging
    expect(lessonFits([], 540, 30, 1140, 600)).toBe(false); // passert i dag
  });
});

describe("mat og drikke i golfbilen", () => {
  const start = new Date(2026, 5, 12, 10, 0).getTime();
  const h = 3_600_000;
  it("kan legges til inntil 24 timer før starten", () => {
    expect(extrasDeadline(start)).toBe(start - 24 * h);
    expect(canAddExtras(start, start - 3 * 24 * h)).toBe(true);
    expect(canAddExtras(start, start - 24 * h)).toBe(true);
  });
  it("er stengt når det er under 24 timer igjen, og etter starten", () => {
    expect(canAddExtras(start, start - 24 * h + 60_000)).toBe(false);
    expect(canAddExtras(start, start - 2 * h)).toBe(false);
    expect(canAddExtras(start, start + h)).toBe(false);
  });
});
