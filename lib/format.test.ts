import { describe, expect, it } from "vitest";
import { formatWhen } from "./format";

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
