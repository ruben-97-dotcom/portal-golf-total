import { describe, expect, it } from "vitest";
import { fmt, getDictionary } from "./index";

describe("i18n", () => {
  it("fyller inn plassholdere og lar ukjente stå", () => {
    expect(fmt("Medlem i {club}", { club: "Sola GK" })).toBe("Medlem i Sola GK");
    expect(fmt("{a} og {b}", { a: 1 })).toBe("1 og {b}");
  });

  it("har tekst for hver modul", () => {
    const t = getDictionary();
    for (const m of Object.values(t.modules)) expect(m.title.length).toBeGreaterThan(0);
  });
});
