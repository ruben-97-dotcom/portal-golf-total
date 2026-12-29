import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handle, returnUrl, siteUrl, validSignature, type Deps } from "./core";

const ID = "11111111-1111-4111-8111-111111111111";
const BOOKING = "22222222-2222-4222-8222-222222222222";
const RETUR = "https://www.clubkey.no/golf-test/betaling";
const payment = { betaling_id: ID, bestilling_id: BOOKING, status: "venter", konto: "acct_A", live: false, belop_ore: 25000, gebyr_ore: 0, okt: "cs_1", betalingsref: null, opprettet: 1_800_000_000, tittel: "Simulator 1", klubb: "Golf Test" };

let db: Record<string, unknown>;
let stripe: Record<string, { status?: number; body: object }>;
let calls: { url: string; init: RequestInit }[];
let rpc: { fn: string; args: Record<string, unknown> }[];
let deps: Deps;
let waits: number[];
let queue: Record<string, unknown[]>;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  calls = [];
  rpc = [];
  waits = [];
  queue = {};
  db = { clubkey_betaling_start: { ok: true, ny: true, ...payment, okt: null }, clubkey_betaling_hent: payment, clubkey_betaling_betalt: "betalt", clubkey_refusjon_fra_stripe: "hele" };
  stripe = { "checkout/sessions": { body: { id: "cs_1", url: "https://checkout.stripe.com/x" } }, "checkout/sessions/cs_1": { body: { status: "open", payment_status: "unpaid", url: "https://checkout.stripe.com/x" } }, refunds: { body: { id: "re_1" } } };
  deps = {
    key: "sk_test_1",
    webhookSecret: "whsec",
    origins: ["https://www.clubkey.no"],
    now: () => 1_800_000_000_000,
    wait: async (ms) => waits.push(ms),
    // Svarene i `queue` brukes først, i rekkefølge.
    db: async (fn, args) => (rpc.push({ fn, args: args as Record<string, unknown> }), queue[fn]?.shift() ?? db[fn] ?? null),
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const r = stripe[url.replace("https://api.stripe.com/v1/", "").replace("https://api.stripe.com/", "")]!;
      return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
    }) as typeof fetch,
  };
});
const post = async (body: object, path = "", headers: Record<string, string> = {}) => {
  const res = await handle(new Request(`https://x.no/clubkey-betaling${path}`, { method: "POST", body: JSON.stringify(body), headers }), deps);
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const start = () => post({ action: "start", slug: "golf-test", bestilling: BOOKING, nokkel: "n", retur: RETUR, belop_ore: 1 });
const paid = { status: "complete", payment_status: "paid", amount_total: 25000, currency: "nok", payment_intent: "pi_1" };

describe("start", () => {
  it("lager betalingen på klubbens egen konto med beløpet fra databasen", async () => {
    expect((await start()).body).toEqual({ ok: true, status: "venter", url: "https://checkout.stripe.com/x", betaling_id: ID });
    const { headers, body } = calls[0]!.init as { headers: Record<string, string>; body: string };
    expect(headers["stripe-account"]).toBe("acct_A");
    expect(headers["idempotency-key"]).toBe(`clubkey-${ID}`);
    const form = new URLSearchParams(body);
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("25000");
    expect(form.get("success_url")).toBe(`${RETUR}?id=${ID}`);
    expect(rpc[0]!.args.p_live).toBe(false);
    expect(rpc.at(-1)).toEqual({ fn: "clubkey_betaling_okt", args: { p_id: ID, p_okt: "cs_1" } });
  });

  it("gir den samme betalingen igjen i stedet for å lage en ny", async () => {
    db.clubkey_betaling_start = { ok: true, ny: false, ...payment };
    expect((await start()).body).toMatchObject({ status: "venter", url: "https://checkout.stripe.com/x" });
    expect(calls.map((c) => c.init.method)).toEqual(["GET"]);
  });

  it("sender videre det databasen avviser, og godtar bare våre returadresser", async () => {
    db.clubkey_betaling_start = { ok: false, error: "Fant ikke bookingen" };
    expect(await start()).toEqual({ status: 400, body: { ok: false, error: "Fant ikke bookingen" } });
    expect(calls).toEqual([]);
    for (const bad of ["https://evil.no/golf-test/betaling", "https://www.clubkey.no.evil.no/a/betaling", "https://www.clubkey.no/golf-test/meg", "tull"]) expect(returnUrl(bad, deps.origins)).toBeNull();
  });

  it("to trykk samtidig: den siste venter på den første og får samme betaling", async () => {
    const busy = { ok: false, error: "Prøv igjen om et lite minutt" };
    queue.clubkey_betaling_start = [busy, busy];
    db.clubkey_betaling_start = { ok: true, ny: false, ...payment };
    expect((await start()).body).toMatchObject({ ok: true, url: "https://checkout.stripe.com/x", betaling_id: ID });
    expect(waits).toEqual([1000, 1000]);
    expect(calls.map((c) => c.init.method)).toEqual(["GET"]);
  });

  it("gir opp etter noen sekunder når den første aldri får svar", async () => {
    db.clubkey_betaling_start = { ok: false, error: "Prøv igjen om et lite minutt" };
    expect(await start()).toEqual({ status: 400, body: { ok: false, error: "Prøv igjen om et lite minutt" } });
    expect(waits).toHaveLength(6);
    expect(calls).toEqual([]);
  });

  it("viser aldri feilen fra Stripe rått", async () => {
    stripe["checkout/sessions"] = { status: 401, body: { error: { message: "Invalid API Key sk_test_1" } } };
    const r = await start();
    expect(r.status).toBe(502);
    expect(JSON.stringify(r.body)).not.toContain("sk_test");
  });

  it("er stengt uten nøkkel", async () => {
    deps.key = "";
    expect((await start()).status).toBe(503);
  });
});

describe("status og refusjon", () => {
  const status = () => post({ action: "status", betaling: ID });

  it("fører betalingen bare når Stripe sier at den er betalt", async () => {
    expect((await status()).body.status).toBe("venter");
    expect(rpc.some((c) => c.fn === "clubkey_betaling_betalt")).toBe(false);
    stripe["checkout/sessions/cs_1"] = { body: paid };
    expect((await status()).body).toEqual({ ok: true, status: "betalt", bestilling_id: BOOKING });
    expect(rpc.at(-1)!.args).toEqual({ p_id: ID, p_belop_ore: 25000, p_betalingsref: "pi_1" });
  });

  it("betaler tilbake når bookingen er borte", async () => {
    stripe["checkout/sessions/cs_1"] = { body: paid };
    db.clubkey_betaling_betalt = "refunderes";
    expect((await status()).body.status).toBe("refundert");
    expect(calls.at(-1)!.init.headers).toMatchObject({ "stripe-account": "acct_A", "idempotency-key": `clubkey-refusjon-${ID}` });
  });

  it("prøver refusjonen på nytt senere når Stripe svikter", async () => {
    db.clubkey_betaling_avbestill = { ok: true, betaling_id: ID };
    db.clubkey_betaling_hent = { ...payment, status: "refunderes", betalingsref: "pi_1" };
    stripe.refunds = { status: 500, body: {} };
    const cancel = () => post({ action: "avbestill", slug: "golf-test", bestilling: BOOKING, nokkel: "n" });
    expect((await cancel()).body).toEqual({ ok: true, status: "refunderes" });
    expect(rpc.some((c) => c.fn === "clubkey_refusjon_fra_stripe")).toBe(false);
    stripe.refunds = { status: 400, body: { error: { code: "charge_already_refunded" } } };
    expect((await status()).body.status).toBe("refundert");
  });

  it("fører utløpte betalinger som avbrutt", async () => {
    stripe["checkout/sessions/cs_1"] = { body: { status: "expired", payment_status: "unpaid" } };
    expect((await status()).body.status).toBe("avbrutt");
  });
});

describe("webhook", () => {
  const event = { type: "checkout.session.completed", account: "acct_B", data: { object: { id: "cs_falsk", payment_status: "paid", metadata: { betaling_id: ID } } } };
  const sign = (body: string, t = 1_800_000_000, secret = "whsec") => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;

  it("krever gyldig og fersk signatur", async () => {
    const body = JSON.stringify(event);
    expect((await post(event, "/webhook")).status).toBe(400);
    expect(await validSignature(body, sign(body, undefined, "feil"), "whsec", deps.now())).toBe(false);
    expect(await validSignature(body, sign(body, 1_799_999_000), "whsec", deps.now())).toBe(false);
    expect(await validSignature(body, sign(body), "", deps.now())).toBe(false);
    expect(rpc).toEqual([]);
  });

  it("stoler ikke på innholdet, men spør Stripe på klubbens egen konto", async () => {
    expect((await post(event, "/webhook", { "stripe-signature": sign(JSON.stringify(event)) })).status).toBe(200);
    expect(calls[0]!.url).toContain("cs_1");
    expect(calls[0]!.init.headers).toMatchObject({ "stripe-account": "acct_A" });
    expect(rpc.some((c) => c.fn === "clubkey_betaling_betalt")).toBe(false);
  });

  it("fører refusjoner klubben gjør selv, bundet til kontoen", async () => {
    const e = { type: "charge.refunded", account: "acct_A", data: { object: { refunded: true, amount_refunded: 25000, payment_intent: "pi_1" } } };
    await post(e, "/webhook", { "stripe-signature": sign(JSON.stringify(e)) });
    expect(rpc).toEqual([{ fn: "clubkey_refusjon_fra_stripe", args: { p_konto: "acct_A", p_betalingsref: "pi_1", p_totalt_ore: 25000, p_gebyr_ore: null } }]);
  });
});

it("en konto er klar bare når Stripe sier det, og stenges når klubben kobler fra", async () => {
  const send = (e: object) => {
    const t = 1_800_000_000;
    return post(e, "/webhook", { "stripe-signature": `t=${t},v1=${createHmac("sha256", "whsec").update(`${t}.${JSON.stringify(e)}`).digest("hex")}` });
  };
  const konto = (status: string) => ({ body: { configuration: { merchant: { capabilities: { card_payments: { status } } } } } });
  const url = "v2/core/accounts/acct_A?include[0]=configuration.merchant";
  stripe[url] = konto("restricted");
  await send({ type: "account.updated", account: "acct_A", data: { object: { charges_enabled: true } } });
  expect(rpc).toEqual([{ fn: "clubkey_stripe_klar", args: { p_konto: "acct_A", p_klar: false } }]);
  expect((calls[0]!.init.headers as Record<string, string>)["stripe-account"]).toBeUndefined();
  stripe[url] = konto("active");
  await send({ type: "account.updated", account: "acct_A" });
  expect(rpc[1]!.args.p_klar).toBe(true);
  await send({ type: "account.application.deauthorized", account: "acct_A" });
  expect(rpc[2]).toEqual({ fn: "clubkey_stripe_klar", args: { p_konto: "acct_A", p_klar: false } });
});

describe("betaling inne i appen", () => {
  const inside = { action: "start", slug: "golf-test", bestilling: BOOKING, nokkel: "n", retur: RETUR, innebygd: true };
  const form = () => new URLSearchParams(calls[0]!.init.body as string);

  it("gir appen det den trenger for å vise betalingen selv, og ingen hemmelig nøkkel", async () => {
    deps.publicKey = "pk_test_1";
    stripe["checkout/sessions"] = { body: { id: "cs_1", url: null, client_secret: "cs_1_secret_x" } };
    const r = await post(inside);
    expect(r.body).toEqual({ ok: true, status: "venter", url: null, betaling_id: ID, innebygd: { hemmelighet: "cs_1_secret_x", nokkel: "pk_test_1", konto: "acct_A" } });
    expect(JSON.stringify(r.body)).not.toContain("sk_test");
    expect(Object.fromEntries(form())).toMatchObject({ ui_mode: "embedded_page", redirect_on_completion: "if_required", return_url: `${RETUR}?id=${ID}` });
    expect(form().has("success_url") || form().has("cancel_url")).toBe(false);
    expect((calls[0]!.init.headers as Record<string, string>)["stripe-version"]).toBe("2026-12-16.endive");
  });

  it("bruker versjonen av Stripe som appen er laget for", () => {
    const js = readFileSync(join(process.cwd(), "node_modules/@stripe/stripe-js/dist/index.js"), "utf8");
    const core = readFileSync(join(process.cwd(), "supabase/functions/clubkey-betaling/core.ts"), "utf8");
    const train = /RELEASE_TRAIN = '(\w+)'/.exec(js)?.[1];
    expect(train).toBeTruthy();
    expect(/EMBED_VERSION = "([\w.-]+)"/.exec(core)?.[1]?.split(".")[1]).toBe(train);
  });

  it("åpner Stripe som egen side når den offentlige nøkkelen mangler eller er fra feil modus", async () => {
    for (const k of [undefined, "", "pk_live_1", "sk_test_1"]) {
      calls = [];
      deps.publicKey = k;
      expect((await post(inside)).body).toMatchObject({ url: "https://checkout.stripe.com/x" });
      expect(form().has("ui_mode")).toBe(false);
    }
  });

  it("er vanlig side når appen ikke ber om noe annet", async () => {
    deps.publicKey = "pk_test_1";
    expect((await start()).body).toEqual({ ok: true, status: "venter", url: "https://checkout.stripe.com/x", betaling_id: ID });
  });

  it("en betaling som er begynt på inne i appen, kan åpnes igjen", async () => {
    deps.publicKey = "pk_test_1";
    db.clubkey_betaling_start = { ok: true, ny: false, ...payment };
    stripe["checkout/sessions/cs_1"] = { body: { status: "open", payment_status: "unpaid", url: null, client_secret: "cs_1_secret_x" } };
    expect((await start()).body).toMatchObject({ status: "venter", url: null, innebygd: { hemmelighet: "cs_1_secret_x", konto: "acct_A" } });
  });
});

describe("pakker", () => {
  const buy = { action: "pakke", slug: "golf-test", pakke: BOOKING, belop_ore: 99000, versjon: "v1", straks: true, okt: "hemmelig", retur: RETUR };
  beforeEach(() => void (db.clubkey_pakke_bestill = { ok: true, id: BOOKING, nokkel: "n1" }));

  it("personen kommer fra økten, som bare sendes som hash", async () => {
    expect((await post({ ...buy, konto: "en-annen" })).body).toEqual({ ok: true, status: "venter", url: "https://checkout.stripe.com/x", betaling_id: ID, id: BOOKING, nokkel: "n1" });
    expect(rpc[0]).toEqual({ fn: "clubkey_pakke_bestill", args: { p_slug: "golf-test", p_okt_hash: expect.stringMatching(/^[0-9a-f]{64}$/), p_pakke: BOOKING, p_belop_ore: 99000, p_endret: "v1", p_straks: true } });
    expect(JSON.stringify([rpc, calls])).not.toContain("hemmelig");
  });
  it.each([undefined, false, "true", 1])("uten et tydelig ja til å bruke pakken med en gang sendes nei: %o", async (straks) => {
    await post({ ...buy, straks });
    expect(rpc[0]!.args).toMatchObject({ p_straks: false });
  });
  it("sier databasen nei, spørres Stripe aldri", async () => {
    db.clubkey_pakke_bestill = { ok: false, error: "Pakken er utsolgt" };
    expect(await post(buy)).toEqual({ status: 400, body: { ok: false, error: "Pakken er utsolgt" } });
    expect(calls).toEqual([]);
  });
  it.each([[{ pakke: "x" }], [{ retur: "https://ond.no/betaling" }]])("avviser %o", async (b) => {
    expect((await post({ ...buy, ...b })).status).toBe(400);
    expect(rpc).toEqual([]);
  });
});

describe("butikken", () => {
  const cart = { action: "butikk", slug: "golf-test", linjer: [{ id: BOOKING, antall: 1 }], belop_ore: 33300, anledning: "naa", navn: "Test Person", telefon: "40000000", epost: "a@b.no", retur: RETUR };
  beforeEach(() => {
    db.golf_butikk_bestill = { ok: true, id: BOOKING, nokkel: "n1" };
    db.clubkey_betaling_min = ID;
  });

  it("bestiller i databasen og gir nøkkelen sammen med betalingssiden", async () => {
    expect((await post(cart, "", { "x-forwarded-for": "1.2.3.4" })).body).toEqual({ ok: true, status: "venter", url: "https://checkout.stripe.com/x", betaling_id: ID, id: BOOKING, nokkel: "n1" });
    expect(rpc[0]).toMatchObject({ fn: "golf_butikk_bestill", args: { p_betal: true, p_sted: "clubkey", p_belop_ore: 33300, p_ip: "1.2.3.4", p_hentes: null } });
    expect(rpc[0]!.args).not.toHaveProperty("p_okt_hash");
  });

  it("sier fra til databasen når det bestilles i SafeGolf, og godtar ingen andre steder", async () => {
    for (const [sted, p_sted] of [["safegolf", "safegolf"], ["nettside", "clubkey"], [undefined, "clubkey"]]) {
      rpc = [];
      await post({ ...cart, sted });
      expect(rpc[0]!.args.p_sted).toBe(p_sted);
    }
  });

  it("økten sendes bare som hash", async () => {
    await post({ ...cart, okt: "hemmelig" });
    expect(rpc[0]!.args.p_okt_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify([rpc, calls])).not.toContain("hemmelig");
  });

  it("utsolgt gir beskjed, og Stripe spørres aldri", async () => {
    db.golf_butikk_bestill = { ok: false, error: "Brus er utsolgt" };
    expect(await post(cart)).toEqual({ status: 400, body: { ok: false, error: "Brus er utsolgt" } });
    expect(calls).toEqual([]);
  });

  it("svarer ikke Stripe, får appen likevel nøkkelen til bestillingen", async () => {
    stripe["checkout/sessions"] = { status: 500, body: {} };
    expect(await post(cart)).toMatchObject({ status: 502, body: { ok: false, id: BOOKING, nokkel: "n1" } });
  });

  it("bestiller ikke når returadressen er fremmed", async () => {
    expect((await post({ ...cart, retur: "https://ond.no/golf-test/betaling" })).status).toBe(400);
    expect(rpc).toEqual([]);
  });

  it("avbryt stenger betalingssiden og gir varene tilbake", async () => {
    stripe["checkout/sessions/cs_1/expire"] = { body: {} };
    stripe["checkout/sessions/cs_1"] = { body: { status: "expired", payment_status: "unpaid" } };
    expect((await post({ action: "avbryt", slug: "golf-test", bestilling: BOOKING, nokkel: "n1" })).body).toEqual({ ok: true, status: "avbrutt" });
    expect(rpc.at(-1)!.fn).toBe("clubkey_betaling_avbrutt");
  });

  it("avbryt fører betalingen når den gikk gjennom likevel", async () => {
    stripe["checkout/sessions/cs_1/expire"] = { status: 400, body: { error: { message: "complete" } } };
    stripe["checkout/sessions/cs_1"] = { body: paid };
    expect((await post({ action: "avbryt", slug: "golf-test", bestilling: BOOKING, nokkel: "n1" })).body.status).toBe("betalt");
  });

  it("avbryt med feil nøkkel gjør ingenting", async () => {
    db.clubkey_betaling_min = null;
    expect((await post({ action: "avbryt", slug: "golf-test", bestilling: BOOKING, nokkel: "x" })).body).toEqual({ ok: true });
    expect(calls).toEqual([]);
  });
});

describe("gebyret til Syntriq", () => {
  const send = (e: object) => post(e, "/webhook", { "stripe-signature": `t=1800000000,v1=${createHmac("sha256", "whsec").update(`1800000000.${JSON.stringify(e)}`).digest("hex")}` });
  const refunded = (extra: object) => ({ type: "charge.refunded", account: "acct_A", data: { object: { refunded: true, payment_intent: "pi_1", application_fee: "fee_1", ...extra } } });

  it("trekkes fra klubben, og kunden betaler det samme", async () => {
    db.clubkey_betaling_start = { ok: true, ny: true, ...payment, okt: null, gebyr_ore: 500 };
    await start();
    const form = new URLSearchParams(calls[0]!.init.body as string);
    expect(form.get("payment_intent_data[application_fee_amount]")).toBe("500");
    expect(form.get("line_items[0][price_data][unit_amount]")).toBe("25000");
  });

  it("0 kr sendes ikke til Stripe, som krever et positivt beløp", async () => {
    await start();
    expect(calls[0]!.init.body).not.toContain("application_fee");
  });

  it("gis tilbake når kunden avbestiller", async () => {
    db.clubkey_betaling_hent = { ...payment, status: "refunderes", betalingsref: "pi_1", gebyr_ore: 500 };
    await post({ action: "status", betaling: ID });
    expect(calls[0]!.init.body).toBe("payment_intent=pi_1&refund_application_fee=true");
  });

  it("gis tilbake også når klubben refunderer selv i Stripe, men bare én gang og bare på våre betalinger", async () => {
    stripe["application_fees/fee_1"] = { body: { amount: 500, amount_refunded: 0 } };
    stripe["application_fees/fee_1/refunds"] = { body: {} };
    await send(refunded({ metadata: { betaling_id: ID } }));
    expect(calls.map((c) => [c.init.method, c.url.split("/v1/")[1]])).toEqual([["GET", "application_fees/fee_1"], ["POST", "application_fees/fee_1/refunds"]]);
    expect(calls.every((c) => !("stripe-account" in (c.init.headers as object)))).toBe(true);
    calls = [];
    stripe["application_fees/fee_1"] = { body: { amount: 500, amount_refunded: 500 } };
    await send(refunded({ metadata: { betaling_id: ID } }));
    expect(calls).toHaveLength(1);
    calls = [];
    db.clubkey_refusjon_fra_stripe = null;
    await send(refunded({}));
    expect(calls).toEqual([]);
  });
});

describe("gebyret til Stripe", () => {
  const url = (ref: string) => `payment_intents/${ref}?expand[]=latest_charge.balance_transaction`;
  const pi = (bt: object | null) => ({ body: { latest_charge: { balance_transaction: bt } } });
  beforeEach(() => void (db.clubkey_pakke_refusjon_venter = []));

  it("hentes fra klubbens konto, uten vårt eget gebyr", async () => {
    db.clubkey_gebyr_mangler = [{ id: ID, konto: "acct_A", betalingsref: "pi_1" }];
    stripe[url("pi_1")] = pi({ currency: "nok", fee: 1230, fee_details: [{ type: "stripe_fee", amount: 730 }, { type: "application_fee", amount: 500 }] });
    expect((await post({ action: "gebyrer" })).body).toEqual({ ok: true });
    expect((calls[0]!.init.headers as Record<string, string>)["stripe-account"]).toBe("acct_A");
    expect(rpc.slice(1)).toEqual([{ fn: "clubkey_gebyr_mangler", args: { p_live: false } }, { fn: "clubkey_stripe_gebyr", args: { p_id: ID, p_ore: 730 } }]);
  });

  it("er det ikke klart, i en annen valuta eller feiler, føres ingenting, og de andre går sin gang", async () => {
    db.clubkey_gebyr_mangler = ["pi_1", "pi_2", "pi_3", "pi_4"].map((betalingsref) => ({ id: betalingsref, konto: "acct_A", betalingsref }));
    stripe[url("pi_1")] = pi(null);
    stripe[url("pi_2")] = pi({ currency: "eur", fee_details: [{ type: "stripe_fee", amount: 5 }] });
    stripe[url("pi_3")] = { status: 404, body: { error: { message: "nei" } } };
    stripe[url("pi_4")] = pi({ currency: "nok", fee_details: [{ type: "stripe_fee", amount: 9 }] });
    await post({ action: "gebyrer" });
    expect(rpc.slice(2).map((r) => r.args)).toEqual([{ p_id: "pi_4", p_ore: 9 }]);
  });
});

describe("AI-treneren", () => {
  const ABO = "33333333-3333-4333-8333-333333333333";
  const AI = "https://www.clubkey.no/golf-test/ai-trener";
  const abo = { abo_id: ABO, konto: "acct_A", belop_ore: 14900, antall: 10, gebyr_prosent: 5.67, okt: "cs_s", stripe_abo: null as string | null, status: "venter", opprettet: 1_800_000_000, klubb: "Golf Test", fort: [] as string[] };
  const nokler = [{ id: BOOKING, nokkel: "n" }];
  const invoice = { currency: "nok", amount_paid: 14900, lines: { data: [{ period: { start: 1_800_000_000, end: 1_802_592_000 } }] }, payments: { data: [{ payment: { payment_intent: "pi_m1" } }] } };
  const INVOICES = "invoices?subscription=sub_1&status=paid&limit=24&expand[]=data.payments";
  beforeEach(() => {
    stripe["checkout/sessions/cs_s"] = { body: { status: "complete", subscription: "sub_1" } };
    stripe["subscriptions/sub_1"] = { body: { status: "active", cancel_at_period_end: false } };
    stripe[INVOICES] = { body: { data: [invoice] } };
    stripe["payment_intents/pi_m1"] = { body: { application_fee_amount: 845 } };
  });
  const last = (fn: string) => rpc.filter((c) => c.fn === fn).at(-1)?.args;

  it("én analyse er en vanlig betaling, og telefonen får nøkkelen", async () => {
    db.clubkey_ai_kjop = { ok: true, id: BOOKING, nokkel: "hemmelig" };
    expect((await post({ action: "ai", slug: "golf-test", belop_ore: 4900, retur: AI })).body).toMatchObject({ ok: true, id: BOOKING, nokkel: "hemmelig", url: "https://checkout.stripe.com/x" });
    expect(last("clubkey_betaling_start")).toMatchObject({ p_bestilling: BOOKING, p_nokkel: "hemmelig" });
    db.clubkey_ai_kjop = { ok: false, error: "Prisen er endret. Last siden på nytt." };
    expect((await post({ action: "ai", slug: "golf-test", belop_ore: 1, retur: AI })).status).toBe(400);
  });

  it("starter abonnementet på klubbens konto, med prisen fra databasen og gebyret i prosent", async () => {
    db.clubkey_ai_abo_start = { ok: true, id: BOOKING, nokkel: "h", ...abo, okt: null };
    expect((await post({ action: "ai-abo", slug: "golf-test", nokler, belop_ore: 1, retur: AI })).body).toEqual({ ok: true, url: "https://checkout.stripe.com/x", id: BOOKING, nokkel: "h" });
    const { headers, body } = calls[0]!.init as { headers: Record<string, string>; body: string };
    expect(headers["stripe-account"]).toBe("acct_A");
    const form = new URLSearchParams(body);
    expect(Object.fromEntries(form)).toMatchObject({ mode: "subscription", "line_items[0][price_data][unit_amount]": "14900", "line_items[0][price_data][recurring][interval]": "month", "subscription_data[application_fee_percent]": "5.67", success_url: `${AI}?abo=1`, cancel_url: AI });
    expect(last("clubkey_ai_abo_okt")).toEqual({ p_id: ABO, p_okt: "cs_1" });
  });

  it("fører en betalt måned med beløp, gebyr og periode fra Stripe, og bare én gang", async () => {
    db.clubkey_ai_abo_mine = [abo];
    expect((await post({ action: "ai-sjekk", slug: "golf-test", nokler })).body).toEqual({ ok: true });
    expect(last("clubkey_ai_abo_betalt")).toEqual({ p_id: ABO, p_belop_ore: 14900, p_betalingsref: "pi_m1", p_gebyr_ore: 845, p_fra: "2027-01-15T08:00:00.000Z", p_til: "2027-02-14T08:00:00.000Z" });
    expect(last("clubkey_ai_abo_status")).toEqual({ p_id: ABO, p_stripe_abo: "sub_1", p_status: "aktiv" });
    expect(calls.every((c) => (c.init.headers as Record<string, string>)["stripe-account"] === "acct_A")).toBe(true);
    rpc = [];
    db.clubkey_ai_abo_mine = [{ ...abo, stripe_abo: "sub_1", status: "aktiv", fort: ["pi_m1"] }];
    await post({ action: "ai-sjekk", slug: "golf-test", nokler });
    expect(last("clubkey_ai_abo_betalt")).toBeUndefined();
  });

  it("gir ingenting før det er betalt, og rydder når kunden ga opp", async () => {
    db.clubkey_ai_abo_mine = [abo];
    stripe["checkout/sessions/cs_s"] = { body: { status: "open", subscription: null } };
    await post({ action: "ai-sjekk", slug: "golf-test", nokler });
    expect(rpc.map((c) => c.fn)).toEqual(["clubkey_ai_abo_mine"]);
    stripe["checkout/sessions/cs_s"] = { body: { status: "expired", subscription: null } };
    await post({ action: "ai-sjekk", slug: "golf-test", nokler });
    expect(last("clubkey_ai_abo_status")).toMatchObject({ p_status: "avbrutt" });
  });

  it("sier opp ut måneden, og bare det som ligger på telefonen", async () => {
    db.clubkey_ai_abo_mine = [];
    expect((await post({ action: "ai-si-opp", slug: "golf-test", nokler })).status).toBe(400);
    db.clubkey_ai_abo_mine = [{ ...abo, stripe_abo: "sub_1", status: "aktiv", fort: ["pi_m1"] }];
    stripe["subscriptions/sub_1"] = { body: { status: "active", cancel_at_period_end: true } };
    calls = [];
    expect((await post({ action: "ai-si-opp", slug: "golf-test", nokler })).status).toBe(200);
    expect(calls[0]!.init).toMatchObject({ method: "POST", body: "cancel_at_period_end=true" });
    expect(last("clubkey_ai_abo_status")).toMatchObject({ p_status: "sagt_opp" });
  });

  it("avslutter med en gang når kortet er avvist", async () => {
    db.clubkey_ai_abo_mine = [{ ...abo, stripe_abo: "sub_1", status: "feilet" }];
    stripe["subscriptions/sub_1"] = { body: { status: "canceled" } };
    stripe[INVOICES] = { body: { data: [] } };
    calls = [];
    await post({ action: "ai-si-opp", slug: "golf-test", nokler });
    expect(calls[0]!.init.method).toBe("DELETE");
    expect(last("clubkey_ai_abo_status")).toMatchObject({ p_status: "avsluttet" });
  });

  it("jobben fortsetter når ett abonnement feiler", async () => {
    db.clubkey_ai_abo_sjekk = [{ ...abo, abo_id: "x", okt: "cs_borte" }, abo];
    stripe["checkout/sessions/cs_borte"] = { status: 404, body: {} };
    expect((await post({ action: "abonnementer" })).body).toEqual({ ok: true });
    expect(last("clubkey_ai_abo_sjekk")).toEqual({ p_live: false });
    expect(last("clubkey_ai_abo_betalt")).toMatchObject({ p_id: ABO });
  });
});

describe("det ubrukte i en pakke", () => {
  const FEE = "application_fees/fee_1";
  const LIST = "refunds?payment_intent=pi_1&limit=100";
  const waiting = { ...payment, belop_ore: 99000, gebyr_ore: 990, status: "refunderes", betalingsref: "pi_1", refunder_ore: 40000 };
  const total = (amount_refunded: number, refunded = false) => ({ type: "charge.refunded", account: "acct_A", data: { object: { refunded, amount_refunded, payment_intent: "pi_1", application_fee: "fee_1", metadata: { betaling_id: ID } } } });
  const posted = () => calls.filter((c) => c.init.method === "POST");
  const send = (event: object) => {
    const [t, payload] = [1_800_000_000, JSON.stringify(event)];
    const sig = createHmac("sha256", "whsec").update(`${t}.${payload}`).digest("hex");
    return handle(new Request("https://x.no/clubkey-betaling/webhook", { method: "POST", body: payload, headers: { "stripe-signature": `t=${t},v1=${sig}` } }), deps);
  };
  const status = () => post({ action: "status", betaling: ID });
  beforeEach(() => {
    db.clubkey_betaling_hent = waiting;
    db.clubkey_pakke_refundert = true;
    stripe[LIST] = { body: { data: [], has_more: false } };
    stripe["payment_intents/pi_1?expand[]=latest_charge"] = { body: { latest_charge: { amount_refunded: 40000, application_fee: "fee_1" } } };
    stripe[FEE] = { body: { amount: 990, amount_refunded: 400 } };
  });

  it("betaler tilbake beløpet fra databasen, merket med betalingen, og fører det Stripe sier", async () => {
    const real = deps.db;
    deps.db = async (fn, args) => {
      const r = await real(fn, args);
      if (fn === "clubkey_pakke_refundert") db.clubkey_betaling_hent = { ...waiting, status: "refundert" };
      return r;
    };
    expect((await status()).body.status).toBe("refundert");
    expect(Object.fromEntries(new URLSearchParams(posted()[0]!.init.body as string))).toEqual({ payment_intent: "pi_1", amount: "40000", "metadata[betaling_id]": ID, refund_application_fee: "true" });
    expect(rpc).toContainEqual({ fn: "clubkey_pakke_refundert", args: { p_konto: "acct_A", p_betalingsref: "pi_1", p_totalt_ore: 40000, p_gebyr_ore: 400 } });
    expect(rpc.some((c) => c.fn === "clubkey_refusjon_fra_stripe")).toBe(false);
  });
  it("er den alt gjort, betales den aldri en gang til, uansett hvor lenge siden det er", async () => {
    stripe[LIST] = { body: { data: [{ status: "succeeded", metadata: { betaling_id: ID } }], has_more: false } };
    await status();
    expect(posted()).toEqual([]);
    expect(rpc).toContainEqual(expect.objectContaining({ fn: "clubkey_pakke_refundert" }));
  });
  it("en refusjon klubben gjorde selv, stopper ikke vår, og en som feilet hos banken, prøves på nytt med ny nøkkel", async () => {
    stripe[LIST] = { body: { data: [{ status: "succeeded", metadata: {} }, { status: "failed", metadata: { betaling_id: ID } }], has_more: false } };
    await status();
    expect(posted()).toHaveLength(1);
    expect((posted()[0]!.init.headers as Record<string, string>)["idempotency-key"]).toBe(`clubkey-pakkerefusjon-${ID}-1`);
  });
  it("vet vi ikke hva som er gjort, betaler vi ikke", async () => {
    for (const bad of [{ body: {} }, { body: { data: [], has_more: true } }, { status: 500, body: {} }]) {
      stripe[LIST] = bad;
      expect((await status()).body.status).toBe("refunderes");
    }
    expect(posted()).toEqual([]);
    expect(rpc.some((c) => c.fn === "clubkey_pakke_refundert")).toBe(false);
  });
  it("har klubben ikke nok på kontoen, venter den, og jobben prøver igjen", async () => {
    stripe.refunds = { status: 400, body: { error: { code: "balance_insufficient" } } };
    expect((await status()).body.status).toBe("refunderes");
    expect(rpc.some((c) => c.fn === "clubkey_pakke_refundert")).toBe(false);
    stripe.refunds = { body: { id: "re_1" } };
    db.clubkey_pakke_refusjon_venter = [ID];
    db.clubkey_gebyr_mangler = [];
    calls = [];
    await post({ action: "gebyrer" });
    expect(posted()).toHaveLength(1);
    expect(rpc).toContainEqual({ fn: "clubkey_pakke_refusjon_venter", args: { p_live: false } });
  });
  it("delvis refusjon gjort i Stripe føres, med det klubben har fått igjen av gebyret", async () => {
    db.clubkey_refusjon_fra_stripe = "del";
    await send(total(10000));
    expect(rpc.map((c) => [c.fn, c.args.p_totalt_ore, c.args.p_gebyr_ore])).toEqual([["clubkey_refusjon_fra_stripe", 10000, null], ["clubkey_refusjon_fra_stripe", 10000, 400]]);
    expect(posted()).toEqual([]);
  });
  it("hele pakken tilbake i Stripe: også hele gebyret", async () => {
    stripe[`${FEE}/refunds`] = { body: {} };
    await send(total(99000, true));
    expect(rpc.map((c) => c.fn)).toEqual(["clubkey_refusjon_fra_stripe"]);
    expect(posted().map((c) => c.url.split("/v1/")[1])).toEqual([`${FEE}/refunds`]);
  });
  it("betalt tilbake før betalingen var ført: betalingen føres først", async () => {
    db.clubkey_betaling_hent = payment;
    stripe["checkout/sessions/cs_1"] = { body: paid };
    db.clubkey_refusjon_fra_stripe = null;
    await send(total(25000, true));
    expect(rpc.map((c) => c.fn)).toEqual(["clubkey_refusjon_fra_stripe", "clubkey_betaling_hent", "clubkey_betaling_betalt", "clubkey_refusjon_fra_stripe"]);
  });
});

describe("betaling fra klubbens nettside", () => {
  const HER = "https://www.golfklubben.no/turneringer?uke=20#pamelding";
  const buy = { action: "nettside", slug: "golf-test", paamelding: BOOKING, retur: HER };
  const merke = { ordrenummer: "1002", klubb: "Golf Test", klubb_id: "golf-test", kanal: "nettside", salgstype: "turnering", mva: "25 %: 50,00 kr", mva_ore: "5000" };
  const form = () => Object.fromEntries(new URLSearchParams(calls[0]!.init.body as string));
  beforeEach(() => {
    db.clubkey_nettside_bestill = { ok: true, id: BOOKING, nokkel: "hemmelig", domene: "golfklubben.no" };
    db.clubkey_betaling_start = { ok: true, ny: true, ...payment, okt: null, merke };
  });

  it("betales på klubbens konto med prisen fra databasen, og kunden kommer tilbake til siden de var på", async () => {
    const r = await post({ ...buy, belop_ore: 1, konto: "acct_ond" }, "", { "x-forwarded-for": "1.2.3.4" });
    expect(r.body).toEqual({ ok: true, status: "venter", url: "https://checkout.stripe.com/x", betaling_id: ID });
    expect(rpc[0]).toEqual({ fn: "clubkey_nettside_bestill", args: { p_slug: "golf-test", p_type: "paamelding", p_ref: BOOKING, p_ip: "1.2.3.4" } });
    expect((calls[0]!.init.headers as Record<string, string>)["stripe-account"]).toBe("acct_A");
    expect(form()).toMatchObject({ "line_items[0][price_data][unit_amount]": "25000", success_url: `https://www.golfklubben.no/turneringer?uke=20&clubkey_betaling=${ID}#pamelding`, cancel_url: `https://www.golfklubben.no/turneringer?uke=20&clubkey_betaling=${ID}&clubkey_avbrutt=1#pamelding` });
  });
  it("nøkkelen til bestillingen går aldri til nettsiden", async () => expect(JSON.stringify(await post(buy))).not.toContain("hemmelig"));
  it("kurs", async () => {
    await post({ ...buy, paamelding: undefined, kurs: BOOKING });
    expect(rpc[0]!.args).toMatchObject({ p_type: "kurs", p_ref: BOOKING });
  });
  it("to faner samtidig: byttes nøkkelen imens, hentes en ny", async () => {
    queue.clubkey_nettside_bestill = [{ ok: true, id: BOOKING, nokkel: "gammel", domene: "golfklubben.no" }];
    queue.clubkey_betaling_start = [{ ok: false, error: "Fant ikke bookingen" }];
    db.clubkey_betaling_start = { ok: true, ny: false, ...payment, merke };
    expect((await post(buy)).body).toMatchObject({ ok: true, url: "https://checkout.stripe.com/x", betaling_id: ID });
    expect(rpc.filter((x) => x.fn === "clubkey_betaling_start").map((x) => x.args.p_nokkel)).toEqual(["gammel", "hemmelig"]);
    expect(calls.map((c) => c.init.method)).toEqual(["GET"]);
  });
  it("prøver høyst seks ganger, og ikke på nytt når svaret er et ordentlig nei", async () => {
    const tries = () => rpc.filter((x) => x.fn === "clubkey_nettside_bestill").length;
    db.clubkey_betaling_start = { ok: false, error: "Fant ikke bookingen" };
    expect(await post(buy)).toEqual({ status: 400, body: { ok: false, error: "Fant ikke bookingen" } });
    expect(tries()).toBe(6);
    rpc = [];
    db.clubkey_betaling_start = { ok: false, error: "Bookingen er avbestilt" };
    expect((await post(buy)).body.error).toBe("Bookingen er avbestilt");
    expect(tries()).toBe(1);
  });
  it("et nytt forsøk legger ikke gamle svar oppå hverandre i adressen", async () => {
    await post({ ...buy, retur: `https://golfklubben.no/?clubkey_betaling=${BOOKING}&clubkey_avbrutt=1` });
    expect(form().success_url).toBe(`https://golfklubben.no/?clubkey_betaling=${ID}`);
  });
  it.each(["https://ond.no/", "http://golfklubben.no/", "https://golfklubben.no.ond.no/", "https://ondgolfklubben.no/", "https://golfklubben.no@ond.no/", "https://a:b@golfklubben.no/", "https://golfklubben.no:8443/", "https://www.clubkey.no/golf-test/meg", "javascript:alert(1)", ""])("sender aldri kunden til %s", async (retur) => {
    expect((await post({ ...buy, retur })).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it("klubber uten domene kan bare bruke prøvesiden vår", () => {
    expect(siteUrl("https://www.clubkey.no/prove-nettside?klubb=golf-test", null, deps.origins)?.href).toBe("https://www.clubkey.no/prove-nettside?klubb=golf-test");
    for (const bad of ["https://golfklubben.no/", "https://www.clubkey.no/annet", "https:///"]) expect(siteUrl(bad, null, deps.origins)).toBeNull();
    expect(siteUrl("https://www.klubb.no/x", "https://WWW.Klubb.no/", [])?.href).toBe("https://www.klubb.no/x");
  });
  it("sier databasen nei, spørres Stripe aldri", async () => {
    db.clubkey_nettside_bestill = { ok: false, error: "Du står på venteliste" };
    expect(await post(buy)).toEqual({ status: 400, body: { ok: false, error: "Du står på venteliste" } });
    expect((await post({ ...buy, paamelding: "x" })).status).toBe(400);
    expect(calls).toEqual([]);
  });
  it("ordrenummer, salgstype, klubb og mva følger med på både økten, betalingen og refusjonen", async () => {
    await post(buy);
    for (const [k, v] of Object.entries({ ...merke, betaling_id: ID })) {
      expect(form()[`metadata[${k}]`]).toBe(v);
      expect(form()[`payment_intent_data[metadata][${k}]`]).toBe(v);
    }
    expect(form()["payment_intent_data[description]"]).toBe("Ordre 1002: Simulator 1");
    db.clubkey_betaling_hent = { ...payment, status: "refunderes", betalingsref: "pi_1", merke };
    calls = [];
    expect((await post({ action: "status", betaling: ID })).body).toMatchObject({ status: "refundert", ordrenr: "1002" });
    expect(form()).toMatchObject({ payment_intent: "pi_1", "metadata[ordrenummer]": "1002" });
  });
  it("månedene i et abonnement får merkelappene i ettertid, og prøves igjen når det feiler", async () => {
    const url = "payment_intents/pi_1?expand[]=latest_charge.balance_transaction";
    const bt = { latest_charge: { balance_transaction: { currency: "nok", fee_details: [{ type: "stripe_fee", amount: 9 }] } } };
    db.clubkey_pakke_refusjon_venter = [];
    db.clubkey_gebyr_mangler = [{ id: ID, konto: "acct_A", betalingsref: "pi_1", merke }];
    stripe[url] = { body: { ...bt, metadata: {} } };
    stripe["payment_intents/pi_1"] = { status: 500, body: {} };
    await post({ action: "gebyrer" });
    expect(rpc.some((c) => c.fn === "clubkey_stripe_gebyr")).toBe(false);
    [stripe["payment_intents/pi_1"], calls] = [{ body: {} }, []];
    await post({ action: "gebyrer" });
    expect(Object.fromEntries(new URLSearchParams(calls[1]!.init.body as string))).toMatchObject({ "metadata[ordrenummer]": "1002", "metadata[betaling_id]": ID });
    expect(rpc.at(-1)!.fn).toBe("clubkey_stripe_gebyr");
    [stripe[url], calls] = [{ body: { ...bt, metadata: { ordrenummer: "1002" } } }, []];
    await post({ action: "gebyrer" });
    expect(calls).toHaveLength(1);
  });
});

describe("kortklager", () => {
  const klage = { id: "dp_1", currency: "nok", amount: 25000, payment_intent: "pi_1", charge: "ch_1", reason: "fraudulent", status: "needs_response", created: 1_800_000_000, evidence_details: { due_by: 1_800_604_800 }, balance_transactions: [{ fee: 15000 }] };
  const send = (type: string, account: string | undefined = "acct_A") => {
    const e = { type, account, data: { object: { ...klage, status: "won", amount: 1 } } };
    return post(e, "/webhook", { "stripe-signature": `t=1800000000,v1=${createHmac("sha256", "whsec").update(`1800000000.${JSON.stringify(e)}`).digest("hex")}` });
  };
  beforeEach(() => void (stripe["disputes/dp_1"] = { body: klage }));

  it("leses på nytt fra klubbens konto og føres med frist og gebyr", async () => {
    db.clubkey_klage_fort = "ok";
    expect((await send("charge.dispute.created")).status).toBe(200);
    expect((calls[0]!.init.headers as Record<string, string>)["stripe-account"]).toBe("acct_A");
    expect(rpc).toEqual([{ fn: "clubkey_klage_fort", args: { p_konto: "acct_A", p_id: "dp_1", p_betalingsref: "pi_1", p_belop_ore: 25000, p_grunn: "fraudulent", p_status: "needs_response", p_frist: "2027-01-22T08:00:00.000Z", p_opprettet: "2027-01-15T08:00:00.000Z", p_gebyr_ore: 15000 } }]);
    expect(calls).toHaveLength(1);
  });
  it("tapt: klubben får igjen gebyret vårt", async () => {
    db.clubkey_klage_fort = "tapt";
    Object.assign(stripe, { "charges/ch_1": { body: { application_fee: "fee_1" } }, "application_fees/fee_1": { body: { amount: 500, amount_refunded: 0 } }, "application_fees/fee_1/refunds": { body: {} } });
    await send("charge.dispute.closed");
    expect(calls.at(-1)!.url).toContain("application_fees/fee_1/refunds");
  });
  it("feiler Stripe, svarer vi med feil, så meldingen kommer igjen", async () => {
    stripe["disputes/dp_1"] = { status: 500, body: {} };
    expect((await send("charge.dispute.closed")).status).toBe(502);
  });
  it("andre valutaer føres ikke", async () => {
    stripe["disputes/dp_1"] = { body: { ...klage, currency: "eur" } };
    await send("charge.dispute.created");
    expect(rpc).toEqual([]);
  });
});
