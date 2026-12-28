import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { GOLFBOX, golfBoxTarget } from "@/lib/golfbox";
import { createRpc, type Rpc } from "@/lib/services/real/syntriqClient";
import { SyntriqSafeGolfService, type PositionSource } from "@/lib/services/real/syntriqSafeGolf";
import { clubhouseVisits } from "./shop";
import { buildPing, MAX_SHARE_MS, type PositionFix } from "./anonymousPosition";

const FIX: PositionFix = { lat: 59.41384912, lng: 5.26801234, accuracyM: 4.6 };
const FIELDS = ["p_accuracy", "p_consent", "p_hole", "p_kind", "p_lat", "p_lng", "p_session", "p_tenant"];

function setup(pingReply: unknown = { ok: true }) {
  let now = 1_000_000;
  let onFix: (f: PositionFix) => void = () => {};
  let onError: (d: boolean) => void = () => {};
  const unwatch = vi.fn();
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const rpc: Rpc = async (fn, args) => {
    calls.push({ fn, args: args as Record<string, unknown> });
    if (fn === "public_clubkey_klubb") return { ok: true, safegolf_klubb: "klubb-1" };
    return fn === "sg_app_ping" ? pingReply : null;
  };
  const source: PositionSource = { watch: (f, e) => ((onFix = f), (onError = e), unwatch) };
  let n = 0;
  const s = new SyntriqSafeGolfService(rpc, { now: () => now }, source, () => `nokkel-${++n}`);
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { s, calls, unwatch, flush, fix: () => onFix(FIX), deny: () => onError(true), pass: (ms: number) => (now += ms), pings: () => calls.filter((c) => c.fn === "sg_app_ping") };
}

describe("SafeGolf-posisjonen er anonym", () => {
  it("sender nøyaktig disse feltene, og ingen av dem peker på en person", () => {
    const ping = buildPing("k", "klubb", FIX);
    expect(Object.keys(ping).sort()).toEqual(FIELDS);
    expect([ping.p_lat, ping.p_lng, ping.p_kind]).toEqual([59.41385, 5.26801, "spiller"]);
  });

  it("koden som bygger og sender posisjonen kjenner verken konto, kontakt, booking eller lagring", () => {
    for (const f of ["lib/domain/anonymousPosition.ts", "lib/services/real/syntriqSafeGolf.ts", "lib/services/real/syntriqClient.ts"]) {
      const src = readFileSync(join(process.cwd(), f), "utf8");
      const imports = [...src.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      const allowed = ["./types", "../types", "./syntriqClient", "@/lib/domain/types", "@/lib/domain/anonymousPosition"];
      expect(imports.filter((i) => !allowed.includes(i!))).toEqual([]);
      const code = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code).not.toMatch(/profile|session\b(?!:)|AuthService|Contact|phone|email|localStorage|sessionStorage|document\.cookie|authorization/i);
    }
  });

  it("kontoen kjenner ikke SafeGolf eller posisjonen", () => {
    const files = ["lib/domain/account.ts", "lib/services/real/syntriqAccount.ts", "components/live/AccountParts.tsx", "components/live/LoginPage.tsx", "supabase/functions/clubkey-konto/core.ts", "supabase/functions/clubkey-konto/index.ts", "supabase/functions/clubkey-konto/passkey.ts", "lib/services/real/passkey.ts", "supabase/syntriq/clubkey-konto-2026-12-22.sql", "supabase/syntriq/clubkey-konto-passnokkel-2026-12-28.sql"];
    for (const f of files) {
      const code = readFileSync(join(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*(\/\/|--).*$/gm, "");
      expect(code, f).not.toMatch(/safegolf|sg_app|sg_player|posisjon|position\b|geolocation|latitude|anonymousPosition/i);
    }
  });

  it("turmodus åpnes uten noe om kontoen, også når man er logget inn", () => {
    const src = readFileSync(join(process.cwd(), "components/welcome/WalkLink.tsx"), "utf8");
    expect(src).toContain('rel="noreferrer"');
    expect(src.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/useAccount|getServices|session|localStorage|onClick/i);
    expect(src.match(/href=\{([^}]*)\}/)![1]).toBe("WALK + club.slug");
  });

  it("kallet har verken informasjonskapsler, innlogging eller henvisningsadresse", async () => {
    const f = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response("null"));
    await createRpc("https://x", "offentlig", f as typeof fetch)("sg_app_ping", buildPing("k", "c", FIX));
    const init = f.mock.calls[0]![1]!;
    expect(init.credentials).toBe("omit");
    expect(init.referrerPolicy).toBe("no-referrer");
    expect(Object.keys(init.headers as object).sort()).toEqual(["apikey", "content-type"]);
  });

  it("får ny nøkkel hver gang man deler, og sletter punktet når man stopper", async () => {
    const t = setup();
    await t.s.start("golf-test");
    t.fix();
    await t.flush();
    expect(t.s.snapshot()).toBe("on");
    await t.s.stop();
    expect(t.unwatch).toHaveBeenCalled();
    expect(t.calls.at(-1)).toEqual({ fn: "sg_player_stop", args: { p_session: "nokkel-1" } });
    t.pass(60_000);
    t.fix(); // etter stopp sendes ingenting
    await t.flush();
    expect(t.pings()).toHaveLength(1);
    await t.s.start("golf-test");
    t.fix();
    await t.flush();
    expect(t.pings().map((p) => p.args.p_session)).toEqual(["nokkel-1", "nokkel-2"]);
  });

  it("gir bare SafeGolf-rammen nøkkelen mens det deles, og siden rundt kjenner ikke brukeren", async () => {
    const t = setup();
    expect(t.s.roundKey()).toBeNull();
    await t.s.start("golf-test");
    expect(t.s.roundKey()).toBeNull();
    t.fix();
    await t.flush();
    expect(t.s.roundKey()).toBe("nokkel-1");
    const stopped = t.s.stop();
    expect(t.s.roundKey()).toBeNull();
    await stopped;
    for (const f of ["components/live/SafeGolfEmbed.tsx", "lib/domain/safegolfBridge.ts"]) {
      const code = readFileSync(join(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/profile|session|useAuth|account|contact|portal\b|phone|email|localStorage|cookie|console\./i);
    }
  });

  it("butikken og lengdene over SafeGolf kjenner kunden, og får derfor aldri vite noe om delingen", () => {
    for (const f of ["components/live/SafeGolfShop.tsx", "components/live/ShopCheckoutPage.tsx", "components/live/StripeSheet.tsx", "components/live/usePaymentResult.ts", "lib/shopReturn.ts", "components/live/TrackmanPage.tsx", "lib/hooks/useTrackman.ts"]) {
      const code = readFileSync(join(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/roundKey|useSharing|sharingMessage|safegolfBridge|anonymousPosition|\.safegolf\.|sg_app|sg_player|geolocation|latitude/i);
    }
    // Siden som viser begge, gir butikken bare hullet og betalingen man kom tilbake fra.
    const page = readFileSync(join(process.cwd(), "components/live/LiveSafeGolfPage.tsx"), "utf8");
    expect(/<SafeGolfShop([\s\S]*?)\/>/.exec(page)![1]).not.toMatch(/state|key|sharing/i);
    expect(/<SafeGolfNumbers([\s\S]*?)\/>/.exec(page)![1]!.trim()).toBe("onClose={() => setNumbers(false)}");
    expect(/useState<(\{ hole[^>]*?)>\(back\)/.exec(page)![1]).toBe("{ hole: number | null; payment: { id: string; cancelled: boolean } | null } | null");
  });

  it("butikken får bare grove klokkeslett for klubbhuset, og de går aldri til klubben", () => {
    const code = (f: string) => readFileSync(join(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    // Rundet til ti minutter, uten hull eller tid som sier hvor man står nå.
    expect(clubhouseVisits([{ minutes: 40, afterHole: 9 }], 1_000_003)).toEqual([{ at: 3_600_000, afterHole: 9 }]);
    // Bestillingen har de samme feltene som før. Hentetiden er den kunden selv velger i kassen.
    expect(/const draft: ShopOrder = \{([^;]*)\};/.exec(code("components/live/ShopCheckoutPage.tsx"))![1]).not.toMatch(/visit|afterHole|plan|hole/i);
    expect(/export interface ShopOrder \{([^}]*(?:\}\[\];[^}]*)?)\}/.exec(code("lib/domain/shop.ts"))![1]).not.toMatch(/visit|afterHole|hole/i);
    for (const f of ["components/live/SafeGolfShop.tsx", "components/live/LiveSafeGolfPage.tsx", "lib/domain/shop.ts"]) expect(code(f), f).not.toMatch(/localStorage|sessionStorage|console\.|fetch\(/);
    // Det kunden kommer tilbake til etter Vipps, husker bare betalingen og hullet, som før.
    expect(code("lib/shopReturn.ts")).not.toMatch(/visit|afterHole/i);
  });

  it("innloggingen til GolfBox går rett dit, og appen leser eller lagrer den aldri", () => {
    const src = readFileSync(join(process.cwd(), "components/live/GolfBoxLink.tsx"), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/ .*$/gm, "");
    expect(src).toContain("action={GOLFBOX.login}");
    expect(new URL(GOLFBOX.login).origin).toBe("https://www.golfbox.no");
    expect(src).not.toMatch(/iframe|useAccount|getServices|sessionStorage|localStorage|cookie|fetch\(|FormData|onChange|onInput|onKey|\.value|defaultValue|console\.|<script/i);
    expect(src).not.toMatch(/preventDefault|golfforbundet/);
    expect(golfBoxTarget({ installed: true, framed: false })).toBe("_self");
    expect(golfBoxTarget({ installed: false, framed: false })).toBe("_blank");
    expect(golfBoxTarget({ installed: true, framed: true })).toBe("_blank");
  });

  it("slagsimulatoren leser posisjonen selv, og kjenner verken delingen, kontoen eller en server", () => {
    for (const f of ["components/live/ShotSimulator.tsx", "lib/hooks/positionOnce.ts", "lib/domain/course/place.ts"]) {
      const code = readFileSync(join(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code, f).not.toMatch(/roundKey|useSharing|sharingMessage|safegolfBridge|anonymousPosition|\.safegolf\.|sg_app|account|useAuth|contact|fetch\(|localStorage|console\./i);
    }
  });

  it("sender høyst hvert tiende sekund og stopper av seg selv", async () => {
    const t = setup();
    await t.s.start("golf-test");
    t.fix();
    t.fix();
    await t.flush();
    expect(t.pings()).toHaveLength(1);
    t.pass(MAX_SHARE_MS);
    t.fix();
    await t.flush();
    expect(t.pings()).toHaveLength(1);
    expect(t.s.snapshot()).toBe("off");
  });

  it("deler ikke uten tillatelse, og sier fra når man er utenfor banen", async () => {
    const t = setup();
    await t.s.start("golf-test");
    t.deny();
    await t.flush();
    expect(t.s.snapshot()).toBe("denied");
    const u = setup({ ok: false, reason: "utenfor_banen" });
    await u.s.start("golf-test");
    u.fix();
    await u.flush();
    expect(u.s.snapshot()).toBe("outside");
  });
});
