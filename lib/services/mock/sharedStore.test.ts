import { describe, expect, it, vi } from "vitest";
import { SharedStore } from "./sharedStore";

describe("SharedStore (uten localStorage)", () => {
  it("gir standardverdien til noe er lagret, og samme objekt tilbake", () => {
    const s = new SharedStore();
    const fallback = { a: 1 };
    expect(s.get("x", fallback)).toBe(fallback);
    s.set("x", { a: 2 });
    const first = s.get("x", fallback);
    expect(first).toEqual({ a: 2 });
    expect(s.get("x", fallback)).toBe(first);
  });

  it("sier fra til abonnenter og nullstiller", () => {
    const s = new SharedStore();
    const cb = vi.fn();
    s.subscribe(cb);
    s.set("y", 1);
    s.clear();
    expect(cb).toHaveBeenCalledTimes(2);
    expect(s.get("y", 0)).toBe(0);
  });
});
