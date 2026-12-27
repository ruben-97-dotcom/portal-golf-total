import { generateKeyPairSync, verify } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bonusData, handle, open, returnUrl, seal, sha256, type Deps } from "./core";

const RETUR = "https://www.clubkey.no/golf-test/logg-inn";
const ID = "11111111-1111-4111-8111-111111111111";
const SECRET = "s".repeat(40);
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
let calls: { fn: string; args: Record<string, unknown> }[];
let reply: Record<string, unknown>;
let sent: { url: string; form: URLSearchParams }[];
let claims: Record<string, unknown>;
let d: Deps;

const jwt = (c: object) => `h.${Buffer.from(JSON.stringify(c)).toString("base64url")}.s`;
const post = (body: object) => handle(new Request("https://x.co/functions/v1/clubkey-konto", { method: "POST", body: JSON.stringify(body) }), d);
const google = (q: string) => handle(new Request(`https://x.co/functions/v1/clubkey-konto/google?${q}`), d);
const arg = (fn: string) => calls.find((c) => c.fn === fn)?.args;

beforeEach(() => {
  calls = [];
  sent = [];
  reply = { clubkey_konto_start: true, clubkey_konto_tilbake: { nonce: "n1", retur: RETUR }, clubkey_konto_godkjent: true, clubkey_konto_fullfor: { navn: "Kari" } };
  claims = { iss: "https://accounts.google.com", aud: "gid", exp: 2000, nonce: "n1", sub: "123", email: "k@x.no", email_verified: true, name: "Kari" };
  vi.spyOn(console, "error").mockImplementation(() => {});
  d = {
    db: async (fn, args) => (calls.push({ fn, args: args as Record<string, unknown> }), reply[fn] ?? null),
    fetch: (async (url: string, init: RequestInit) => {
      sent.push({ url, form: new URLSearchParams(init.body as string) });
      return Response.json({ id_token: jwt(claims), refresh_token: "apple-hemmelig" });
    }) as unknown as typeof fetch,
    selfUrl: "https://x.co/functions/v1/clubkey-konto",
    origins: ["https://www.clubkey.no"],
    secret: SECRET,
    google: { id: "gid", secret: "gs" },
    apple: { id: "aid", team: "team", keyId: "kid", key: privateKey.export({ type: "pkcs8", format: "pem" }) as string },
    now: () => 1_000_000,
  };
});

describe("innlogging", () => {
  it("viser bare det som er satt opp", async () => {
    expect(await (await post({ action: "status" })).json()).toEqual({ ok: true, leverandorer: ["apple", "google"] });
    d.apple.key = "";
    expect(await (await post({ action: "status" })).json()).toEqual({ ok: true, leverandorer: ["google"] });
    d.secret = "kort";
    expect(await (await post({ action: "status" })).json()).toEqual({ ok: true, leverandorer: [] });
    expect((await post({ action: "start", leverandor: "google" })).status).toBe(503);
  });

  it("sender bare folk tilbake til vår egen innloggingsside", () => {
    expect(returnUrl(`${RETUR}?x=1#y`, d.origins)).toBe(RETUR);
    for (const bad of ["https://evil.no/golf-test/logg-inn", "https://www.clubkey.no/golf-test/meg", "https://www.clubkey.no.evil.no/a/logg-inn", "javascript:alert(1)", ""]) expect(returnUrl(bad, d.origins)).toBeNull();
  });

  it("start: databasen får bare hashen av state", async () => {
    const r = (await (await post({ action: "start", leverandor: "google", retur: RETUR, utfordring: "a".repeat(64) })).json()) as { url: string };
    const u = new URL(r.url);
    expect(u.origin).toBe("https://accounts.google.com");
    expect(u.searchParams.get("redirect_uri")).toBe("https://x.co/functions/v1/clubkey-konto/google");
    expect(arg("clubkey_konto_start")).toMatchObject({ p_state_hash: await sha256(u.searchParams.get("state")!), p_nonce: u.searchParams.get("nonce"), p_retur: RETUR });
    expect((await post({ action: "start", leverandor: "google", retur: "https://evil.no/a/logg-inn", utfordring: "a".repeat(64) })).status).toBe(400);
  });

  it("google: engangskoden går bak #, og databasen får bare hashen", async () => {
    const res = await google("code=c&state=s");
    const [base, hash] = res.headers.get("location")!.split("#kode=");
    expect([res.status, base]).toEqual([303, RETUR]);
    expect(arg("clubkey_konto_godkjent")).toMatchObject({ p_subjekt: "123", p_navn: "Kari", p_epost: "k@x.no", p_apple_token: null, p_kode_hash: await sha256(hash!) });
  });

  it.each([["feil mottaker", { aud: "annen" }], ["feil utsteder", { iss: "https://evil.no" }], ["utløpt", { exp: 1 }], ["feil nonce", { nonce: "n2" }], ["uten id", { sub: "" }]])("avviser id_token: %s", async (_n, wrong) => {
    Object.assign(claims, wrong);
    expect((await google("code=c&state=s")).headers.get("location")).toBe(`${RETUR}#feil=feilet`);
    expect(arg("clubkey_konto_godkjent")).toBeUndefined();
  });

  it("ubekreftet e-post lagres ikke, avbrutt og utløpt håndteres", async () => {
    claims.email_verified = false;
    await google("code=c&state=s");
    expect(arg("clubkey_konto_godkjent")!.p_epost).toBe("");
    expect((await google("error=access_denied&state=s")).headers.get("location")).toBe(`${RETUR}#feil=avbrutt`);
    reply.clubkey_konto_tilbake = null;
    expect((await google("code=c&state=s")).status).toBe(400);
  });

  it("apple: gyldig signatur, navnet fra første gang, og kryptert tilgang", async () => {
    Object.assign(claims, { iss: "https://appleid.apple.com", aud: "aid", name: undefined, email_verified: "true" });
    const form = new URLSearchParams({ code: "c", state: "s", user: JSON.stringify({ name: { firstName: "Ola", lastName: "Nordmann" } }) });
    const res = await handle(new Request("https://x.co/clubkey-konto/apple", { method: "POST", body: form.toString() }), d);
    expect(res.headers.get("location")).toContain("#kode=");
    const [h, b, s] = sent[0]!.form.get("client_secret")!.split(".");
    expect(verify("sha256", Buffer.from(`${h}.${b}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s!, "base64url"))).toBe(true);
    const a = arg("clubkey_konto_godkjent")!;
    expect(a.p_navn).toBe("Ola Nordmann");
    expect(a.p_apple_token).not.toContain("apple-hemmelig");
    expect(await open(SECRET, a.p_apple_token as string, "apple")).toBe("apple-hemmelig");
  });

  it("fullfør: økten vises bare for telefonen", async () => {
    const r = (await (await post({ action: "fullfor", kode: "k", bevis: "b" })).json()) as { okt: string };
    expect(arg("clubkey_konto_fullfor")).toEqual({ p_kode_hash: await sha256("k"), p_utfordring: await sha256("b"), p_token_hash: await sha256(r.okt) });
    reply.clubkey_konto_fullfor = null;
    expect((await post({ action: "fullfor", kode: "k", bevis: "b" })).status).toBe(400);
  });
});

describe("kontoen", () => {
  it("synk: nøkkelen lagres kryptert og låst til bookingen, og kommer tilbake", async () => {
    d.db = async (fn, args) => {
      calls.push({ fn, args: args as Record<string, unknown> });
      return { profil: {}, bookinger: (args as { p_nye: object[] }).p_nye };
    };
    const r = await (await post({ action: "synk", okt: "t", bookinger: [{ slug: "golf-test", id: ID, nokkel: "hemmelig" }, { slug: "X", id: "1", nokkel: "a" }, null] })).json();
    expect(r).toEqual({ ok: true, profil: {}, bookinger: [{ slug: "golf-test", id: ID, nokkel: "hemmelig" }] });
    expect(JSON.stringify(calls)).not.toContain('"hemmelig"');
    expect(await open(SECRET, await seal(SECRET, "x", ID), "annen")).toBeNull();
  });

  it("utløpt økt gir 401", async () => {
    for (const body of [{ action: "synk" }, { action: "slett" }, { action: "klubber", klubber: [] }]) expect((await post({ okt: "t", ...body })).status).toBe(401);
  });

  it("klubber: tom liste er et svar, ugyldige navn avvises", async () => {
    reply.clubkey_konto_klubber = { klubber: [] };
    expect((await post({ action: "klubber", okt: "t", klubber: [] })).status).toBe(200);
    expect((await post({ action: "klubber", okt: "t", klubber: ["<b>"] })).status).toBe(400);
    expect((await post({ action: "klubber", okt: "t", klubber: [], portal: ["<b>"] })).status).toBe(400);
    expect((await post({ action: "klubber", okt: "t" })).status).toBe(400);
  });

  it("sletting trekker tilbake tilgangen hos Apple, og feil der stopper ikke slettingen", async () => {
    reply.clubkey_konto_slett = { apple: [await seal(SECRET, "apple-hemmelig", "apple")] };
    expect((await post({ action: "slett", okt: "t" })).status).toBe(200);
    expect([sent[0]!.url, sent[0]!.form.get("token")]).toEqual(["https://appleid.apple.com/auth/revoke", "apple-hemmelig"]);
    d.fetch = (async () => {
      throw new Error("nett");
    }) as unknown as typeof fetch;
    expect((await post({ action: "slett", okt: "t" })).status).toBe(200);
  });
});

describe("TrackMan-tallene", () => {
  it("lagrer bare tall per kølle, med hashen av økten", async () => {
    reply.clubkey_konto_trackman = { koller: { D: { carry: 230 } }, endret: 5 };
    const r = await post({ action: "trackman", okt: "o", endret: 1000, koller: { D: { carry: 230, speed: 70.12345, navn: "Kari", spin: "x" }, "<b>": { carry: 1 }, "7i": "x" } });
    expect(await r.json()).toEqual({ ok: true, koller: { D: { carry: 230 } }, endret: 5 });
    expect(arg("clubkey_konto_trackman")).toEqual({ p_token_hash: await sha256("o"), p_koller: { D: { carry: 230, speed: 70.123 } }, p_endret: "1970-01-01T00:00:01.000Z" });
  });
  it("henter uten å lagre, og avviser ugyldig innhold og økt", async () => {
    expect((await post({ action: "trackman", okt: "o" })).status).toBe(401);
    expect(arg("clubkey_konto_trackman")).toMatchObject({ p_koller: null, p_endret: null });
    for (const koller of [null, "x", [1]]) expect((await post({ action: "trackman", okt: "o", endret: 1000, koller })).status).toBe(400);
  });
});

describe("klubbonus", () => {
  it("personen finnes fra økten, og bare kjente felter slipper gjennom", async () => {
    reply.clubkey_maal = { ok: true, aktiv: true };
    const r = await post({ action: "bonus", okt: "t", klubb: "golf-test", handling: "innsjekk", data: { kode: "0123456789abcdef0123", konto: "en-annen", type: "simulator" } });
    expect(await r.json()).toEqual({ ok: true, bonus: { ok: true, aktiv: true } });
    expect(arg("clubkey_maal")).toEqual({ p_token_hash: await sha256("t"), p_slug: "golf-test", p_handling: "innsjekk", p: { kode: "0123456789abcdef0123" } });
  });
  it("ugyldig økt gir 401", async () => expect((await post({ action: "bonus", okt: "x", klubb: "golf-test", handling: "hent" })).status).toBe(401));
  it.each([[{ handling: "gi_premie" }], [{ handling: "hent", klubb: "../x" }], [{ handling: "innsjekk", data: { kode: "x" } }], [{ handling: "svar", data: { quiz: ID, svar: [1, "2"] } }], [{ handling: "quiz", data: {} }]])("avviser %o", async (b) => {
    expect((await post({ action: "bonus", okt: "t", klubb: "golf-test", ...b })).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it("quizsvar", () => expect(bonusData("svar", { quiz: ID.toUpperCase(), svar: [0, 2] })).toEqual({ quiz: ID, svar: [0, 2] }));
});
