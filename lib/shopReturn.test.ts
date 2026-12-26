import { beforeEach, expect, it, vi } from "vitest";
import { forgetReturn, rememberReturn, returnPath } from "./shopReturn";

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal("sessionStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
});

it("en betaling fra SafeGolf går tilbake til hullet man var på", () => {
  rememberReturn("p1", 8);
  expect(returnPath("golf-test", "p1", false)).toBe("/golf-test/safegolf?betaling=p1&hull=8");
  expect(returnPath("golf-test", "p1", true)).toBe("/golf-test/safegolf?betaling=p1&hull=8&avbrutt=1");
  rememberReturn("p2", null);
  expect(returnPath("golf-test", "p2", false)).toBe("/golf-test/safegolf?betaling=p2");
});

it("andre betalinger går til den vanlige siden", () => {
  expect(returnPath("golf-test", "p1", false)).toBeNull();
  rememberReturn("p1", 8);
  expect(returnPath("golf-test", "p2", false)).toBeNull();
  expect(returnPath("golf-test", "", false)).toBeNull();
  forgetReturn();
  expect(returnPath("golf-test", "p1", false)).toBeNull();
});

it("tåler at lagringen er blokkert eller ødelagt", () => {
  vi.stubGlobal("sessionStorage", { getItem: () => "{", setItem: () => { throw new Error(); }, removeItem: () => { throw new Error(); } });
  rememberReturn("p1", 8);
  forgetReturn();
  expect(returnPath("golf-test", "p1", false)).toBeNull();
});
