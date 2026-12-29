import { createHash, generateKeyPairSync, sign, verify, type KeyObject } from "node:crypto";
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
    passkeys: true,
    now: () => 1_000_000,
  };
});

describe("innlogging", () => {
  it("viser bare det som er satt opp", async () => {
    expect(await (await post({ action: "status" })).json()).toEqual({ ok: true, leverandorer: ["apple", "google"], passnokkel: true });
    d.apple.key = "";
    expect(await (await post({ action: "status" })).json()).toEqual({ ok: true, leverandorer: ["google"], passnokkel: true });
    d.secret = "kort";
    expect(await (await post({ action: "status" })).json()).toEqual({ ok: true, leverandorer: [], passnokkel: false });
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

describe("pakkene i butikken", () => {
  it("virker også uten økt, og sender økten bare som hash", async () => {
    reply.clubkey_pakker = { paa: true, medlem: false, antall: 2 };
    expect(await (await post({ action: "pakker", klubb: "golf-test" })).json()).toEqual({ ok: true, pakker: { paa: true, medlem: false, antall: 2 } });
    expect(arg("clubkey_pakker")).toEqual({ p_token_hash: null, p_slug: "golf-test" });
    calls.length = 0;
    await post({ action: "pakker", klubb: "golf-test", okt: "t", konto: "en-annen" });
    expect(arg("clubkey_pakker")).toEqual({ p_token_hash: await sha256("t"), p_slug: "golf-test" });
  });
  it("avviser en rar klubb", async () => expect((await post({ action: "pakker", klubb: "../x" })).status).toBe(400));
});

describe("lommeboka", () => {
  const nokkel = "a".repeat(64);
  const tid = { post: ID, starter: "2027-07-01T08:00:00.000Z", slutter: "2027-07-01T09:00:00.000Z" };
  it.each([
    ["lommebok", {}, "clubkey_lommebok", {}],
    ["tilgode_botte", { produkt: ID }, "clubkey_tilgode_botte", { p_produkt: ID }],
    ["tilgode_betal", { bestilling: ID, nokkel }, "clubkey_tilgode_betal", { p_bestilling: ID, p_nokkel: nokkel }],
    ["tilgode_tid", tid, "clubkey_tilgode_tid", { p: tid }],
    ["pakke_refusjon", { kjop: ID, gjor: "se", belop_ore: 5 }, "clubkey_pakke_refusjon", { p_kjop: ID, p_gjor: "se", p_belop_ore: null }],
    ["pakke_refusjon", { kjop: ID, gjor: "be", belop_ore: 79200 }, "clubkey_pakke_refusjon", { p_kjop: ID, p_gjor: "be", p_belop_ore: 79200 }],
    ["tilgode_tid", { bestilling: ID, nokkel }, "clubkey_tilgode_tid", { p: { bestilling: ID, nokkel } }],
  ])("%s: personen finnes fra økten, og bare kjente felter slipper gjennom", async (action, data, fn, args) => {
    reply[fn] = { ok: true, paa: true };
    const r = await post({ action, okt: "t", klubb: "golf-test", konto: "en-annen", minutter: 0, ...data });
    expect(await r.json()).toEqual({ ok: true, svar: { ok: true, paa: true } });
    expect(arg(fn)).toEqual({ p_token_hash: await sha256("t"), p_slug: "golf-test", ...args });
  });
  it("et nei fra databasen kommer fram med teksten, og ugyldig økt gir 401", async () => {
    reply.clubkey_tilgode_betal = { ok: false, error: "Du har ikke nok tilgode til denne timen" };
    const r = await post({ action: "tilgode_betal", okt: "t", klubb: "golf-test", bestilling: ID, nokkel });
    expect([r.status, await r.json()]).toEqual([409, { ok: false, error: "Du har ikke nok tilgode til denne timen" }]);
    expect((await post({ action: "lommebok", okt: "x", klubb: "golf-test" })).status).toBe(401);
  });
  it.each([{ action: "lommebok", klubb: "../x" }, { action: "tilgode_botte", produkt: "x" }, { action: "tilgode_betal", bestilling: ID }, { action: "tilgode_betal", bestilling: ID, nokkel: "x y" }, { action: "tilgode_tid", ...tid, starter: "i morgen" }, { action: "tilgode_tid", ...tid, bestilling: ID }, { action: "pakke_refusjon", kjop: "x", gjor: "se" }, { action: "pakke_refusjon", kjop: ID, gjor: "godkjenn" }, { action: "pakke_refusjon", kjop: ID, gjor: "be" }, { action: "pakke_refusjon", kjop: ID, gjor: "be", belop_ore: -1 }])("avviser %o", async (b) => {
    expect((await post({ okt: "t", klubb: "golf-test", ...b })).status).toBe(400);
    expect(calls).toEqual([]);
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
  it.each([[{ handling: "gi_premie" }], [{ handling: "hent", klubb: "../x" }], [{ handling: "innsjekk", data: { kode: "x" } }], [{ handling: "svar", data: { quiz: ID, svar: [1, "2"] } }], [{ handling: "quiz", data: {} }], [{ handling: "kupong", data: { kupong: "1" } }]])("avviser %o", async (b) => {
    expect((await post({ action: "bonus", okt: "t", klubb: "golf-test", ...b })).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it("kupong", () => expect(bonusData("kupong", { kupong: ID, konto: "en-annen" })).toEqual({ kupong: ID }));
  it("samtykke og runder: bare det serveren skal ha", () => {
    expect([bonusData("samtykke", { versjon: 1, navn: "Kari" }), bonusData("samtykke", {}), bonusData("trekk_samtykke", { a: 1 })]).toEqual([{ versjon: 1 }, null, {}]);
    expect([bonusData("slett_runder", {}), bonusData("slett_runder", { id: ID }), bonusData("slett_runder", { id: "alle" })]).toEqual([{}, { id: ID }, null]);
    const runde = { bane: ID, dag: "2027-05-01", time: 6, hull: 9 };
    expect(bonusData("runde", { ...runde, rute: [[59, 5]], ferdig: "08:12", hulltider: [12, 14] })).toEqual(runde);
    expect([{ time: 6.5 }, { time: 24 }, { hull: 19 }, { dag: "2027-05-01T06:12" }, { bane: "x" }].map((o) => bonusData("runde", { ...runde, ...o }))).toEqual([null, null, null, null, null]);
  });
  it("quizsvar", () => expect(bonusData("svar", { quiz: ID.toUpperCase(), svar: [0, 2] })).toEqual({ quiz: ID, svar: [0, 2] }));
});

describe("Face ID og fingeravtrykk", () => {
  const ORIGIN = "https://www.clubkey.no";
  const KEY = "nokkel_00000000001";
  const url = (b: Buffer | string) => Buffer.from(b).toString("base64url");
  const client = (type: string, challenge: string, origin = ORIGIN) => url(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const spki = (k: KeyObject) => url(k.export({ type: "spki", format: "der" }));
  const auth = ({ rp = "clubkey.no", flags = 5, count = 7 } = {}) => {
    const n = Buffer.alloc(4);
    n.writeUInt32BE(count);
    return Buffer.concat([createHash("sha256").update(rp).digest(), Buffer.from([flags]), n]);
  };
  function answer(challenge: string, o: { origin?: string; type?: string; rp?: string; flags?: number; key?: KeyObject } = {}) {
    const klientdata = client(o.type ?? "webauthn.get", challenge, o.origin);
    const a = auth(o);
    const signed = Buffer.concat([a, createHash("sha256").update(Buffer.from(klientdata, "base64url")).digest()]);
    return { action: "passnokkel_inn", id: KEY, klientdata, autentisering: url(a), signatur: url(sign("sha256", signed, o.key ?? ec.privateKey)) };
  }
  beforeEach(() => {
    Object.assign(reply, { clubkey_konto_passnokkel_start: { konto: ID, navn: "k@x.no", nokler: [KEY] }, clubkey_konto_passnokkel_ny: true, clubkey_konto_passnokkel_hent: { nokkel: spki(ec.publicKey), algoritme: -7 }, clubkey_konto_passnokkel_inn: { navn: "Kari" } });
  });
  const start = async (o: object = {}) => (await post({ action: "passnokkel_start", side: ORIGIN, ...o })).json();

  it("starter bare fra våre egne sider, og røper ingenting uten økt", async () => {
    expect((await post({ action: "passnokkel_start", side: "https://ond.no" })).status).toBe(400);
    const r = await start();
    expect(Object.keys(r).sort()).toEqual(["ok", "rp", "utfordring"]);
    expect(r.rp).toBe("clubkey.no");
    expect(arg("clubkey_konto_passnokkel_start")).toMatchObject({ p_hash: await sha256(r.utfordring), p_token_hash: null });
    expect(await start({ okt: "t" })).toMatchObject({ navn: "k@x.no", nokler: [KEY] });
  });
  it("legger til en nøkkel, og avviser det som ikke er en nøkkel", async () => {
    const ny = { action: "passnokkel_ny", okt: "t", id: KEY, nokkel: spki(ec.publicKey), algoritme: -7, klientdata: client("webauthn.create", "abc") };
    expect((await post(ny)).status).toBe(200);
    expect(arg("clubkey_konto_passnokkel_ny")).toMatchObject({ p_hash: await sha256("abc"), p_token_hash: await sha256("t"), p_id: KEY });
    for (const o of [{ nokkel: "x".repeat(60) }, { algoritme: 1 }, { id: "kort" }, { klientdata: client("webauthn.get", "abc") }, { klientdata: client("webauthn.create", "abc", "https://ond.no") }]) expect((await post({ ...ny, ...o })).status).toBe(400);
  });
  it("logger inn med riktig signatur, og gir en ny økt", async () => {
    // Signaturene er litt ulike i lengde fra gang til gang.
    for (let i = 0; i < 40; i++) expect((await post(answer("abc"))).status).toBe(200);
    const r = await (await post(answer("abc"))).json();
    expect(r.profil).toEqual({ navn: "Kari" });
    expect(arg("clubkey_konto_passnokkel_hent")).toEqual({ p_hash: await sha256("abc"), p_id: KEY });
    expect(calls.at(-1)!.args).toEqual({ p_id: KEY, p_teller: 7, p_token_hash: await sha256(r.okt) });
    reply.clubkey_konto_passnokkel_hent = { nokkel: spki(rsa.publicKey), algoritme: -257 };
    expect((await post(answer("abc", { key: rsa.privateKey }))).status).toBe(200);
  });
  it.each([
    ["feil nøkkel", { key: generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey }],
    ["annen side", { origin: "https://ond.no" }],
    ["annet domene", { rp: "ond.no" }],
    ["uten ansikt, finger eller kode", { flags: 1 }],
    ["feil slags svar", { type: "webauthn.create" }],
  ])("stopper %s", async (_navn, o) => {
    expect((await post(answer("abc", o))).status).toBe(400);
    expect(arg("clubkey_konto_passnokkel_inn")).toBeUndefined();
  });
  it("stopper endrede svar, brukt utfordring og ukjent nøkkel", async () => {
    expect((await post({ ...answer("abc"), autentisering: url(auth({ count: 8 })) })).status).toBe(400);
    expect((await post({ ...answer("abc"), signatur: "AAAA" })).status).toBe(400);
    reply.clubkey_konto_passnokkel_hent = null;
    expect((await post(answer("abc"))).status).toBe(400);
    expect(arg("clubkey_konto_passnokkel_inn")).toBeUndefined();
  });
  it("er av til SQL-en er kjørt", async () => {
    d.passkeys = false;
    expect((await post({ action: "status" })).status).toBe(200);
    expect(await (await post({ action: "status" })).json()).toMatchObject({ passnokkel: false });
    expect((await post(answer("abc"))).status).toBe(503);
    expect(calls).toEqual([]);
  });
});
