import { describe, expect, it } from "vitest";
import { formatCountdown, formatDate, formatKr, formatDay, formatWhen } from "./format";

const L = { today: "I dag", yesterday: "I går" };

describe("formatWhen", () => {
  const now = new Date(2026, 11, 4, 12, 0).getTime();
  it("sier i dag og i går med klokkeslett", () => {
    expect(formatWhen(new Date(2026, 11, 4, 7, 0).getTime(), now, L)).toBe("I dag 07:00");
    expect(formatWhen(new Date(2026, 11, 3, 14, 10).getTime(), now, L)).toBe("I går 14:10");
  });
  it("gir dato for eldre", () => {
    expect(formatWhen(new Date(2026, 10, 20, 9, 0).getTime(), now, L)).toMatch(/20\./);
  });
});

describe("formatDay", () => {
  const now = new Date(2026, 11, 4, 12, 0).getTime(); // fredag
  const D = { today: "I dag", tomorrow: "I morgen", weekdays: ["Søn", "Man", "Tir", "Ons", "Tor", "Fre", "Lør"] };
  it("sier i dag, i morgen og ellers ukedag", () => {
    expect(formatDay(new Date(2026, 11, 4, 18).getTime(), now, D)).toBe("I dag");
    expect(formatDay(new Date(2026, 11, 5, 9).getTime(), now, D)).toBe("I morgen");
    expect(formatDay(new Date(2026, 11, 10, 10).getTime(), now, D)).toBe("Tor");
  });
});

describe("formatCountdown", () => {
  const C = { inNow: "nå", inMinutes: "om {m} min", inHours: "om {h} t", inHoursMinutes: "om {h} t {m} min" };
  it("gir timer og minutter", () => {
    expect(formatCountdown((5 * 60 + 15) * 60_000, C)).toBe("om 5 t 15 min");
    expect(formatCountdown(2 * 3_600_000, C)).toBe("om 2 t");
    expect(formatCountdown(40 * 60_000 - 5_000, C)).toBe("om 40 min");
    expect(formatCountdown(-1, C)).toBe("nå");
  });
});

describe("formatKr", () => {
  it("formaterer kroner som designet", () => {
    expect(formatKr(300)).toBe("300 kr");
    expect(formatKr(2500)).toBe("2 500 kr");
    expect(formatKr(50 / 60, 2)).toBe("0,83 kr");
  });
});

describe("formatDate", () => {
  const labels = { today: "I dag", tomorrow: "I morgen", weekdays: ["Søn", "Man", "Tir", "Ons", "Tor", "Fre", "Lør"], monthsShort: ["jan", "feb", "mar", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "des"] };
  const now = new Date(2026, 11, 10, 12).getTime();
  it("i dag, i morgen og ellers ukedag og dato", () => {
    expect(formatDate(new Date(2026, 11, 10, 8), now, labels)).toBe("I dag");
    expect(formatDate(new Date(2026, 11, 11), now, labels)).toBe("I morgen");
    expect(formatDate(new Date(2027, 0, 8), now, labels)).toBe("Fre 8. jan");
  });
});
