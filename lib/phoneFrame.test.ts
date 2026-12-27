import { describe, expect, it } from "vitest";
import { framesPath, phoneFrameScript, PHONE_FRAME_QUERY } from "./phoneFrame";

describe("telefonen på PC", () => {
  it("rammer inn appen, men ikke demosiden og API-et", () => {
    expect(framesPath("/")).toBe(true);
    expect(framesPath("/nordvegen")).toBe(true);
    expect(framesPath("/nordvegen/book/simulator")).toBe(true);
    expect(framesPath("/demo")).toBe(false);
    expect(framesPath("/demo/x")).toBe(false);
    expect(framesPath("/api/vaer")).toBe(false);
    expect(framesPath("/store")).toBe(false);
    expect(framesPath("/innsjekk")).toBe(false);
    expect(framesPath("/demonstrasjon")).toBe(true);
  });

  it("skriptet i <head> bruker samme regel", () => {
    expect(phoneFrameScript).toContain(JSON.stringify(PHONE_FRAME_QUERY));
    const re = new RegExp(phoneFrameScript.match(/!\/(.*?)\/\.test/)![1]!);
    for (const p of ["/demo", "/api/vaer", "/store", "/innsjekk", "/nordvegen", "/"]) expect(!re.test(p)).toBe(framesPath(p));
  });
});
