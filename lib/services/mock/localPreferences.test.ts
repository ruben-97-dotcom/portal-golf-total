import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalPreferenceStore } from "./localPreferences";

describe("valgene i SafeGolf som huskes på telefonen", () => {
  afterEach(() => vi.unstubAllGlobals());
  const setup = () => {
    const saved = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) });
    return { saved, store: new LocalPreferenceStore() };
  };
  it("husker bare ja eller nei til deling, og er ikke spurt fra start", () => {
    const { saved, store } = setup();
    expect(store.getShareChoice()).toBeNull();
    store.setShareChoice(true);
    expect([store.getShareChoice(), [...saved.values()]]).toEqual([true, ["ja"]]);
    store.setShareChoice(false);
    expect([store.getShareChoice(), [...saved.values()]]).toEqual([false, ["nei"]]);
  });
  it("husker innstillingene på hullet, og tåler ødelagt lagring", () => {
    const { saved, store } = setup();
    expect(store.getSafeGolfSettings()).toBeNull();
    const chosen = { turnering: true, vaken: true, mat: false, tee: "Gul" };
    store.setSafeGolfSettings(chosen);
    expect(store.getSafeGolfSettings()).toEqual(chosen);
    saved.set("clubkey.safegolf.innstillinger", "{");
    expect(store.getSafeGolfSettings()).toBeNull();
  });
});
