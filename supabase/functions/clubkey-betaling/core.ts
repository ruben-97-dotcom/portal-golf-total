/**
 * Betaling i Clubkey-appen og på klubbenes nettsider, med Stripe Connect. Ren logikk over fetch, uten Deno, så den testes i Vitest (core.test.ts).
 *
 * Klubben har sin egen Stripe-konto, og betalingen skjer rett på den (Stripe-Account). Reglene, beløpet og hvem som får
 * betale hva står i databasen (supabase/syntriq/clubkey-betaling-2026-12-22.sql). Stripe er alltid fasit for om noe er
 * betalt: vi spør Stripe på nytt, både når brukeren kommer tilbake og når webhooken melder fra.
 */
export interface Deps {
  db: (fn: string, args: object) => Promise<unknown>;
  fetch: typeof fetch;
  /** Plattformens hemmelige nøkkel. Tom = betaling er ikke satt opp. */
  key: string;
  webhookSecret: string;
  /** Plattformens offentlige nøkkel. Tom = betalingen kan ikke vises inne i appen, og Stripe åpnes som egen side. */
  publicKey?: string;
  /** Adressene Stripe får sende brukeren tilbake til. */
  origins: string[];
  now: () => number;
  wait: (ms: number) => Promise<unknown>;
}

interface Payment {
  betaling_id: string;
  bestilling_id: string;
  status: "venter" | "betalt" | "avbrutt" | "refunderes" | "refundert";
  konto: string;
  live: boolean;
  belop_ore: number;
  /** Gebyret til Syntriq, låst da betalingen startet. */
  gebyr_ore: number;
  /** Bare pakker: det som skal betales tilbake når noe av pakken er brukt eller betalt tilbake før. Ellers hele beløpet. */
  refunder_ore?: number | null;
  okt: string | null;
  betalingsref: string | null;
  opprettet: number;
  tittel: string;
  klubb: string;
  /** Merkelappene på betalingen hos Stripe: ordrenummer, salgstype, klubb, kanal og mva. Aldri noe om kunden. */
  merke?: Record<string, string>;
}
type Rejected = { ok: false; error: string };

/** Abonnement på AI-treneren (supabase/syntriq/clubkey-ai-trener-2026-12-26.sql). `fort`: månedene som alt er ført. */
interface Subscription {
  abo_id: string;
  konto: string;
  belop_ore: number;
  gebyr_prosent: number;
  okt: string | null;
  stripe_abo: string | null;
  status: "venter" | "aktiv" | "sagt_opp" | "feilet" | "avsluttet" | "avbrutt";
  opprettet: number;
  klubb: string;
  fort: string[];
}

export class StripeError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

/** Versjonen av Stripe som @stripe/stripe-js i appen er laget for. Må byttes samtidig med den. */
const EMBED_VERSION = "2026-12-16.endive";
/** Det appen trenger for å vise betalingen hos seg selv. Alt her er laget for å ligge i nettleseren. */
type Embed = { hemmelighet: string; nokkel: string; konto: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, apikey", "access-control-allow-methods": "POST, OPTIONS" };
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
const betalingId = (o: Record<string, unknown>) => text((o.metadata as Record<string, unknown> | undefined)?.betaling_id);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** `konto` er klubbens konto. null = plattformen selv (gebyrene ligger der). */
async function stripe(d: Deps, konto: string | null, path: string, form?: Record<string, string>, idempotencyKey?: string, version?: string): Promise<Record<string, unknown>> {
  const res = await d.fetch(`https://api.stripe.com/v1/${path}`, {
    method: form ? "POST" : "GET",
    headers: {
      authorization: `Bearer ${d.key}`,
      ...(konto ? { "stripe-account": konto } : {}),
      ...(form ? { "content-type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
      ...(version ? { "stripe-version": version } : {}),
    },
    body: form && new URLSearchParams(form).toString(),
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const e = (body.error ?? {}) as { message?: string; code?: string };
    throw new StripeError(e.message ?? `Stripe svarte ${res.status}`, e.code ?? "");
  }
  return body;
}

/** Klubbkontoene er laget i Stripes v2-API (serverfunksjonen stripe-oppsett i portal-syntriq), og leses der. */
async function accountReady(d: Deps, konto: string): Promise<boolean> {
  const res = await d.fetch(`https://api.stripe.com/v2/core/accounts/${konto}?include[0]=configuration.merchant`, {
    headers: { authorization: `Bearer ${d.key}`, "stripe-version": "2026-12-16.endive" },
  });
  if (!res.ok) throw new Error(`Stripe svarte ${res.status} på kontoen`);
  const a = (await res.json()) as { configuration?: { merchant?: { capabilities?: { card_payments?: { status?: string } } } } };
  return a.configuration?.merchant?.capabilities?.card_payments?.status === "active";
}

/** Merkelapper som skjemafelt. Tomme verdier ville slettet dem hos Stripe, så de hoppes over. */
const tags = (prefix: string, merke: Record<string, string> = {}) =>
  Object.fromEntries(Object.entries(merke).flatMap(([k, v]) => (v ? [[`${prefix}[${k}]`, String(v).slice(0, 500)]] : [])));

async function get(d: Deps, id: string): Promise<Payment | null> {
  return (await d.db("clubkey_betaling_hent", { p_id: id })) as Payment | null;
}

async function refund(d: Deps, p: Payment, ref: string): Promise<"refunderes" | "refundert"> {
  try {
    await stripe(d, p.konto, "refunds", { payment_intent: ref, ...tags("metadata", p.merke), ...(p.gebyr_ore > 0 ? { refund_application_fee: "true" } : {}) }, `clubkey-refusjon-${p.betaling_id}`);
  } catch (e) {
    if (!(e instanceof StripeError && e.code === "charge_already_refunded")) {
      // Blir stående som «refunderes», og prøves på nytt neste gang noen spør om status.
      console.error("[clubkey-betaling] refusjon", p.betaling_id, (e as Error).message);
      return "refunderes";
    }
  }
  // Uten beløp betaler Stripe tilbake alt som er igjen.
  await d.db("clubkey_refusjon_fra_stripe", { p_konto: p.konto, p_betalingsref: ref, p_totalt_ore: p.belop_ore, p_gebyr_ore: null });
  return "refundert";
}

/** Det klubben har fått igjen av gebyret vårt. Det ligger på plattformens konto. */
const feeReturned = async (d: Deps, fee: string) => Number((await stripe(d, null, `application_fees/${encodeURIComponent(fee)}`)).amount_refunded) || 0;

/**
 * Det ubrukte i en pakke. Nøkkelen mot dobbel betaling varer bare et døgn hos Stripe, og en delvis refusjon kan gå flere ganger.
 * Derfor er refusjonen merket med betalingen, og vi ser etter den før vi lager en ny. Hvor mye som er betalt, kommer fra Stripe.
 */
async function refundPackage(d: Deps, p: Payment, ref: string): Promise<Payment["status"]> {
  try {
    const list = await stripe(d, p.konto, `refunds?payment_intent=${encodeURIComponent(ref)}&limit=100`);
    // Vet vi ikke sikkert, betaler vi heller ikke.
    if (!Array.isArray(list.data) || list.has_more === true) throw new Error("ufullstendig liste over refusjoner");
    const ours = rows(list).filter((r) => betalingId(r) === p.betaling_id);
    const failed = ours.filter((r) => r.status === "failed" || r.status === "canceled").length;
    if (failed === ours.length) {
      const form = { payment_intent: ref, amount: String(p.refunder_ore), ...tags("metadata", p.merke), "metadata[betaling_id]": p.betaling_id, ...(p.gebyr_ore > 0 ? { refund_application_fee: "true" } : {}) };
      await stripe(d, p.konto, "refunds", form, `clubkey-pakkerefusjon-${p.betaling_id}-${failed}`).catch((e: unknown) => {
        if (!(e instanceof StripeError && e.code === "charge_already_refunded")) throw e;
      });
    }
    const charge = (await stripe(d, p.konto, `payment_intents/${encodeURIComponent(ref)}?expand[]=latest_charge`)).latest_charge as Record<string, unknown> | null;
    const fee = text(charge?.application_fee);
    await d.db("clubkey_pakke_refundert", { p_konto: p.konto, p_betalingsref: ref, p_totalt_ore: Number(charge?.amount_refunded) || 0, p_gebyr_ore: fee ? await feeReturned(d, fee) : null });
    return (await get(d, p.betaling_id))?.status ?? "refunderes";
  } catch (e) {
    // Blir stående som «refunderes». Jobben hvert kvarter prøver igjen.
    console.error("[clubkey-betaling] pakkerefusjon", p.betaling_id, (e as Error).message);
    return "refunderes";
  }
}

/** Alt som venter på at pengene skal gå tilbake, også det Stripe sa nei til sist (f.eks. for lite på klubbens konto). */
async function retryRefunds(d: Deps): Promise<void> {
  for (const id of (await d.db("clubkey_pakke_refusjon_venter", { p_live: /^(sk|rk)_live_/.test(d.key) })) as string[]) {
    const p = await get(d, id);
    if (p?.status === "refunderes") await settle(d, p);
  }
}

/** Refunderer klubben selv i Stripe, beholder Stripe gebyret vårt. Da gir vi det tilbake. Trygg å kalle flere ganger. */
async function returnFee(d: Deps, fee: string): Promise<void> {
  const f = await stripe(d, null, `application_fees/${encodeURIComponent(fee)}`);
  if (Number(f.amount_refunded) < Number(f.amount)) await stripe(d, null, `application_fees/${encodeURIComponent(fee)}/refunds`, {}, `clubkey-gebyr-${fee}`);
}

/** Hva Stripe selv tok for betalingene, til regnskapet. Vårt eget gebyr er ikke med. Feiler én, prøves den igjen senere. */
async function collectFees(d: Deps): Promise<void> {
  const missing = (await d.db("clubkey_gebyr_mangler", { p_live: /^(sk|rk)_live_/.test(d.key) })) as { id: string; konto: string; betalingsref: string; merke?: Record<string, string> }[];
  for (const m of missing) {
    try {
      const pi = await stripe(d, m.konto, `payment_intents/${encodeURIComponent(m.betalingsref)}?expand[]=latest_charge.balance_transaction`);
      const bt = (pi.latest_charge as { balance_transaction?: { currency?: string; fee_details?: { type: string; amount: number }[] } | null } | null)?.balance_transaction;
      if (!bt?.fee_details || bt.currency !== "nok") continue;
      // Månedene i et abonnement lages av Stripe, uten merkelapper. De får sine her. Gebyret føres sist, så en feil prøves igjen.
      if (m.merke && !(pi.metadata as Record<string, unknown> | undefined)?.ordrenummer)
        await stripe(d, m.konto, `payment_intents/${encodeURIComponent(m.betalingsref)}`, { ...tags("metadata", m.merke), "metadata[betaling_id]": m.id });
      await d.db("clubkey_stripe_gebyr", { p_id: m.id, p_ore: bt.fee_details.reduce((sum, f) => sum + (f.type === "application_fee" ? 0 : f.amount), 0) });
    } catch (e) {
      console.error("[clubkey-betaling] stripe-gebyr", m.id, (e as Error).message);
    }
  }
}

/** Spør Stripe hva som har skjedd, og fører det. Trygg å kalle så mange ganger man vil. */
async function settle(d: Deps, p: Payment): Promise<{ status: Payment["status"]; url: string | null; innebygd?: Embed }> {
  if (p.status === "refunderes" && p.betalingsref) return { status: await (p.refunder_ore ? refundPackage : refund)(d, p, p.betalingsref), url: null };
  if (p.status !== "venter" || !p.okt) return { status: p.status, url: null };
  const s = await stripe(d, p.konto, `checkout/sessions/${encodeURIComponent(p.okt)}`);
  if (s.payment_status === "paid") {
    const ref = text(s.payment_intent);
    const status = (await d.db("clubkey_betaling_betalt", { p_id: p.betaling_id, p_belop_ore: s.currency === "nok" ? s.amount_total : null, p_betalingsref: ref })) as Payment["status"];
    return { status: status === "refunderes" ? await refund(d, p, ref) : status, url: null };
  }
  if (s.status === "expired") {
    await d.db("clubkey_betaling_avbrutt", { p_id: p.betaling_id });
    return { status: "avbrutt", url: null };
  }
  if (s.status !== "open") return { status: "venter", url: null };
  return text(s.url) ? { status: "venter", url: text(s.url) } : { status: "venter", url: null, innebygd: embed(d, p, s) };
}

/** Den offentlige nøkkelen må høre til samme modus som den hemmelige, ellers åpnes betalingen aldri. */
const canEmbed = (d: Deps) => new RegExp(`^pk_${/^(sk|rk)_live_/.test(d.key) ? "live" : "test"}_`).test(d.publicKey ?? "");
const embed = (d: Deps, p: Payment, s: Record<string, unknown>): Embed | undefined =>
  canEmbed(d) && text(s.client_secret) ? { hemmelighet: text(s.client_secret), nokkel: d.publicKey!, konto: p.konto } : undefined;

const iso = (seconds: unknown) => new Date(Number(seconds) * 1000).toISOString();
const rows = (v: unknown) => ((v as { data?: Record<string, unknown>[] } | undefined)?.data ?? []) as Record<string, unknown>[];

/** Spør Stripe om abonnementet: hvilke måneder som er betalt, og om det fortsatt går. Trygg å kalle så mange ganger man vil. */
async function syncSubscription(d: Deps, a: Subscription): Promise<void> {
  const get = (path: string) => stripe(d, a.konto, path, undefined, undefined, EMBED_VERSION);
  let id = a.stripe_abo;
  if (!id) {
    if (!a.okt) return;
    const s = await get(`checkout/sessions/${encodeURIComponent(a.okt)}`);
    id = text(s.subscription) || null;
    if (!id) return s.status === "expired" ? void (await d.db("clubkey_ai_abo_status", { p_id: a.abo_id, p_stripe_abo: null, p_status: "avbrutt" })) : undefined;
  }
  const sub = await get(`subscriptions/${encodeURIComponent(id)}`);
  for (const inv of rows(await get(`invoices?subscription=${encodeURIComponent(id)}&status=paid&limit=24&expand[]=data.payments`))) {
    const ref = rows(inv.payments).map((p) => text((p.payment as Record<string, unknown> | undefined)?.payment_intent)).find(Boolean);
    const period = rows(inv.lines)[0]?.period as { start?: number; end?: number } | undefined;
    if (!ref || !period?.end || inv.currency !== "nok" || !(Number(inv.amount_paid) > 0) || a.fort.includes(ref)) continue;
    const pi = await get(`payment_intents/${encodeURIComponent(ref)}`);
    await d.db("clubkey_ai_abo_betalt", { p_id: a.abo_id, p_belop_ore: inv.amount_paid, p_betalingsref: ref, p_gebyr_ore: Number(pi.application_fee_amount) || 0, p_fra: iso(period.start), p_til: iso(period.end) });
  }
  const state = text(sub.status);
  const status = ["canceled", "incomplete_expired"].includes(state) ? "avsluttet" : !["active", "trialing"].includes(state) ? "feilet" : sub.cancel_at_period_end === true || sub.cancel_at ? "sagt_opp" : "aktiv";
  // Kortet er ikke belastet ennå (kunden står fortsatt hos Stripe). Da er det ikke noe abonnement.
  if (state === "incomplete") return;
  await d.db("clubkey_ai_abo_status", { p_id: a.abo_id, p_stripe_abo: id, p_status: status });
}

/** Ett abonnement som feiler, skal ikke stoppe de andre. */
async function syncSubscriptions(d: Deps, list: Subscription[]): Promise<void> {
  for (const a of list) {
    try {
      await syncSubscription(d, a);
    } catch (e) {
      console.error("[clubkey-betaling] abonnement", a.abo_id, (e as Error).message);
    }
  }
}

async function cancelNow(d: Deps, a: Subscription): Promise<void> {
  const res = await d.fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(a.stripe_abo!)}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${d.key}`, "stripe-account": a.konto, "stripe-version": EMBED_VERSION },
  });
  if (!res.ok && res.status !== 404) throw new Error(`Stripe svarte ${res.status} på oppsigelsen`);
}

async function subscribe(d: Deps, body: Record<string, unknown>, ip: string): Promise<Response> {
  const back = returnUrl(text(body.retur), d.origins);
  if (!back) return json(400, { ok: false, error: "Ugyldig returadresse" });
  const a = (await d.db("clubkey_ai_abo_start", {
    p_slug: text(body.slug), p_nokler: keysOf(body), p_belop_ore: Number.isInteger(body.belop_ore) ? body.belop_ore : null, p_live: /^(sk|rk)_live_/.test(d.key), p_ip: ip,
  })) as (Subscription & { ok: true; id: string; nokkel: string }) | Rejected;
  if (!a.ok) return json(400, { ok: false, error: a.error });
  back.search = "";
  const cancel = new URL(back);
  back.searchParams.set("abo", "1");
  const s = await stripe(
    d,
    a.konto,
    "checkout/sessions",
    {
      mode: "subscription",
      locale: "nb",
      success_url: back.toString(),
      cancel_url: cancel.toString(),
      expires_at: String(a.opprettet + 35 * 60),
      client_reference_id: a.abo_id,
      "metadata[abo_id]": a.abo_id,
      "subscription_data[metadata][abo_id]": a.abo_id,
      ...tags("subscription_data[metadata]", { klubb: a.klubb, kanal: "app", salgstype: "aitrener" }),
      ...(a.gebyr_prosent > 0 ? { "subscription_data[application_fee_percent]": String(a.gebyr_prosent) } : {}),
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "nok",
      "line_items[0][price_data][unit_amount]": String(a.belop_ore),
      "line_items[0][price_data][recurring][interval]": "month",
      "line_items[0][price_data][product_data][name]": `AI-trener – ${a.klubb}`.slice(0, 120),
    },
    `clubkey-abo-${a.abo_id}`,
    EMBED_VERSION,
  );
  await d.db("clubkey_ai_abo_okt", { p_id: a.abo_id, p_okt: s.id });
  return json(200, { ok: true, url: text(s.url), id: a.id, nokkel: a.nokkel });
}

/** Nøklene telefonen fikk ved kjøpene. */
const keysOf = (body: Record<string, unknown>) =>
  (Array.isArray(body.nokler) ? (body.nokler as Record<string, unknown>[]) : []).slice(-100).map((n) => ({ id: text(n?.id).slice(0, 60), nokkel: text(n?.nokkel).slice(0, 100) }));

/** Bare våre egne adresser, ellers kunne betalingen brukes til å sende folk til et fremmed nettsted. */
export function returnUrl(raw: string, origins: string[]): URL | null {
  try {
    const u = new URL(raw);
    return origins.includes(u.origin) && /^\/[a-z0-9-]+\/(betaling|ai-trener)$/.test(u.pathname) ? u : null;
  } catch {
    return null;
  }
}

/** Siden på klubbens nettside der betalingen ble laget. */
const BACK = "clubkey_betaling";
const CANCELLED = "clubkey_avbrutt";
/** Prøvesiden vår, for klubber uten egen nettside. */
const TRY = "/prove-nettside";

/** Bare domenet klubben er registrert med hos oss (tenants.domain), med eller uten www. Resten av adressen er som kunden hadde den. */
export function siteUrl(raw: string, domain: string | null, origins: string[]): URL | null {
  try {
    const u = new URL(raw);
    const own = (domain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
    const club = own.includes(".") && u.protocol === "https:" && !u.port && (u.hostname === own || u.hostname === `www.${own}`);
    if (raw.length > 1500 || u.username || u.password || !(club || (origins.includes(u.origin) && u.pathname === TRY))) return null;
    u.searchParams.delete(BACK);
    u.searchParams.delete(CANCELLED);
    return u;
  } catch {
    return null;
  }
}

/** Svarene fra clubkey_betaling_start når den samme betalingen startes to steder samtidig. Testes mot databasen i portal-syntriq (golf-felles-betaling.test.sql). */
const BUSY = "Prøv igjen om et lite minutt"; // Den andre venter på Stripe.
const GONE = "Fant ikke bookingen"; // Den andre har fått en nyere nøkkel (bare nettsiden).

/** `site`: betalingen kommer fra klubbens nettside, og kunden skal tilbake dit. */
async function start(d: Deps, body: Record<string, unknown>, site: URL | null = null, retry = true): Promise<Response> {
  const back = site ? new URL(site) : returnUrl(text(body.retur), d.origins);
  if (!back) return json(400, { ok: false, error: "Ugyldig returadresse" });
  const claim = async () =>
    (await d.db("clubkey_betaling_start", {
      p_slug: text(body.slug),
      p_bestilling: body.bestilling,
      p_nokkel: text(body.nokkel),
      p_live: /^(sk|rk)_live_/.test(d.key),
    })) as (Payment & { ok: true; ny: boolean }) | Rejected;
  let p = await claim();
  // To trykk eller to faner: vent på den første, så begge kommer til samme betaling. Databasen lager aldri to.
  for (let i = 0; i < 6 && !p.ok && p.error === BUSY; i++) {
    await d.wait(1000);
    p = await claim();
  }
  if (!p.ok) return json(400, { ok: false, error: p.error });

  if (!p.ny) {
    const { status, ...way } = await settle(d, p);
    if (status === "avbrutt" && retry) return start(d, body, site, false);
    return json(200, { ok: true, status, ...way, betaling_id: p.betaling_id });
  }
  if (!site) back.search = "";
  back.searchParams.set(site ? BACK : "id", p.betaling_id);
  const cancel = new URL(back);
  cancel.searchParams.set(site ? CANCELLED : "avbrutt", "1");
  // Inne i appen (butikken i SafeGolf). Betalingsmåter som må ut av siden, f.eks. Vipps, sender kunden tilbake til samme adresse.
  const inside = !site && body.innebygd === true && canEmbed(d);
  // Ingen payment_method_types: klubben velger kort, Vipps, Apple Pay osv. i sitt eget Stripe-dashbord.
  const s = await stripe(
    d,
    p.konto,
    "checkout/sessions",
    {
      mode: "payment",
      locale: "nb",
      ...(inside
        ? { ui_mode: "embedded_page", redirect_on_completion: "if_required", return_url: back.toString() }
        : { success_url: back.toString(), cancel_url: cancel.toString() }),
      // Stripe krever minst 30 minutter.
      expires_at: String(p.opprettet + 35 * 60),
      client_reference_id: p.betaling_id,
      ...tags("metadata", p.merke),
      "metadata[betaling_id]": p.betaling_id,
      ...tags("payment_intent_data[metadata]", p.merke),
      "payment_intent_data[metadata][betaling_id]": p.betaling_id,
      ...(p.merke?.ordrenummer ? { "payment_intent_data[description]": `Ordre ${p.merke.ordrenummer}: ${p.tittel}`.slice(0, 200) } : {}),
      // Stripe trekker gebyret fra klubbens beløp. Kunden betaler det samme.
      ...(p.gebyr_ore > 0 ? { "payment_intent_data[application_fee_amount]": String(p.gebyr_ore) } : {}),
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": "nok",
      "line_items[0][price_data][unit_amount]": String(p.belop_ore),
      "line_items[0][price_data][product_data][name]": `${p.tittel || "Booking"} – ${p.klubb}`.slice(0, 120),
    },
    `clubkey-${p.betaling_id}${inside ? "-inne" : ""}`,
    inside ? EMBED_VERSION : undefined,
  );
  await d.db("clubkey_betaling_okt", { p_id: p.betaling_id, p_okt: s.id });
  return json(200, { ok: true, status: "venter", url: text(s.url) || null, innebygd: inside ? embed(d, p, s) : undefined, betaling_id: p.betaling_id });
}

/** Stripe-Signature: HMAC-SHA256 av «tid.innhold», høyst fem minutter gammel. */
export async function validSignature(payload: string, header: string, secret: string, nowMs: number): Promise<boolean> {
  const parts = header.split(",").map((x) => x.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!secret || !/^\d+$/.test(t) || Math.abs(nowMs / 1000 - Number(t)) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const [k, v = ""] of parts) {
    if (k !== "v1" || !/^[0-9a-f]{64}$/.test(v)) continue;
    const sig = Uint8Array.from(v.match(/../g)!, (h) => parseInt(h, 16));
    if (await crypto.subtle.verify("HMAC", key, sig, enc.encode(`${t}.${payload}`))) return true;
  }
  return false;
}

/** Penger tilbake, hele eller en del, av oss eller av klubben selv i Stripe. Databasen fører bare det som er nytt. */
async function refunded(d: Deps, konto: string, charge: Record<string, unknown>): Promise<void> {
  const fee = text(charge.application_fee);
  const post = (gebyr: number | null) => d.db("clubkey_refusjon_fra_stripe", { p_konto: konto, p_betalingsref: charge.payment_intent, p_totalt_ore: Number(charge.amount_refunded) || 0, p_gebyr_ore: gebyr });
  let result = await post(null);
  if (!result && UUID.test(betalingId(charge))) {
    // Betalt tilbake før vi rakk å føre betalingen.
    const p = await get(d, betalingId(charge));
    if (p?.status !== "venter" || p.konto !== konto) return;
    await settle(d, p);
    result = await post(null);
  }
  // null: ikke vår betaling. Klubben kan ha annet salg på kontoen sin. Feiler gebyret, sender Stripe meldingen på nytt.
  if (!result || !fee) return;
  if (result === "hele") await returnFee(d, fee);
  else await post(await feeReturned(d, fee));
}

/** Kunden har klaget til banken. Klagen leses på nytt fra Stripe, for meldingene kan komme i feil rekkefølge. */
async function dispute(d: Deps, konto: string, id: string): Promise<void> {
  const k = await stripe(d, konto, `disputes/${encodeURIComponent(id)}`);
  if (k.currency !== "nok" || !text(k.payment_intent)) return;
  const due = Number((k.evidence_details as { due_by?: number | null } | undefined)?.due_by) || 0;
  const cost = Array.isArray(k.balance_transactions) ? (k.balance_transactions as { fee?: number }[]).reduce((sum, t) => sum + (Number(t.fee) || 0), 0) : 0;
  const result = await d.db("clubkey_klage_fort", {
    p_konto: konto, p_id: id, p_betalingsref: k.payment_intent, p_belop_ore: k.amount, p_grunn: text(k.reason), p_status: text(k.status),
    p_frist: due > 0 ? iso(due) : null, p_opprettet: iso(k.created), p_gebyr_ore: Math.max(cost, 0),
  });
  if (result !== "tapt") return;
  // Hele salget er tapt. Da skal klubben heller ikke betale gebyret vårt.
  const fee = text((await stripe(d, konto, `charges/${encodeURIComponent(text(k.charge))}`)).application_fee);
  if (fee) await returnFee(d, fee);
}

async function webhook(d: Deps, req: Request): Promise<Response> {
  const payload = await req.text();
  if (!(await validSignature(payload, req.headers.get("stripe-signature") ?? "", d.webhookSecret, d.now()))) return json(400, { ok: false });
  const event = JSON.parse(payload) as { type?: string; account?: string; data?: { object?: Record<string, unknown> } };
  const o = event.data?.object ?? {};
  if (event.type?.startsWith("checkout.session.")) {
    const id = betalingId(o);
    const p = UUID.test(id) ? await get(d, id) : null;
    if (p) await settle(d, p);
  } else if (event.type === "charge.refunded" && event.account && text(o.payment_intent)) {
    await refunded(d, event.account, o);
  } else if (event.type?.startsWith("charge.dispute.") && event.account && /^\w+$/.test(text(o.id))) {
    await dispute(d, event.account, text(o.id));
  } else if (event.type === "account.updated" && /^acct_\w+$/.test(event.account ?? "")) {
    await d.db("clubkey_stripe_klar", { p_konto: event.account, p_klar: await accountReady(d, event.account!) });
  } else if (event.type === "account.application.deauthorized" && event.account) {
    await d.db("clubkey_stripe_klar", { p_konto: event.account, p_klar: false });
  }
  return json(200, { ok: true });
}

const ipOf = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim();

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { ok: false, error: "Metoden er ikke tillatt" });
  if (!d.key) return json(503, { ok: false, error: "Betaling er ikke satt opp ennå" });
  try {
    if (new URL(req.url).pathname.endsWith("/webhook")) return await webhook(d, req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    if (body.action === "gebyrer") {
      // Pengene til medlemmene først. Feiler det, skal gebyrene hentes likevel.
      await retryRefunds(d).catch((e: unknown) => console.error("[clubkey-betaling] refusjoner", (e as Error).message));
      await collectFees(d);
      return json(200, { ok: true });
    }
    if (body.action === "start") {
      if (!UUID.test(text(body.bestilling))) return json(400, { ok: false, error: "Fant ikke bookingen" });
      return await start(d, body);
    }
    if (body.action === "baller") {
      if (!UUID.test(text(body.produkt)) || !returnUrl(text(body.retur), d.origins)) return json(400, { ok: false, error: "Ukjent produkt" });
      const o = (await d.db("clubkey_baller_bestill", { p_slug: text(body.slug), p_produkt_id: body.produkt, p_ip: ipOf(req) })) as { ok: true; id: string; nokkel: string } | Rejected;
      if (!o.ok) return json(400, { ok: false, error: o.error });
      const res = await start(d, { ...body, bestilling: o.id, nokkel: o.nokkel });
      return json(res.status, { ...((await res.json()) as object), id: o.id, nokkel: o.nokkel });
    }
    if (body.action === "ai") {
      if (!returnUrl(text(body.retur), d.origins)) return json(400, { ok: false, error: "Ugyldig returadresse" });
      const o = (await d.db("clubkey_ai_kjop", { p_slug: text(body.slug), p_belop_ore: Number.isInteger(body.belop_ore) ? body.belop_ore : null, p_ip: ipOf(req) })) as { ok: true; id: string; nokkel: string } | Rejected;
      if (!o.ok) return json(400, { ok: false, error: o.error });
      const res = await start(d, { ...body, bestilling: o.id, nokkel: o.nokkel });
      return json(res.status, { ...((await res.json()) as object), id: o.id, nokkel: o.nokkel });
    }
    if (body.action === "nettside") {
      // Klubbens nettside sender bare hvilken påmelding det gjelder. Klubb, pris og hvor kunden kan sendes tilbake, kommer fra databasen.
      const kurs = UUID.test(text(body.kurs));
      if (!kurs && !UUID.test(text(body.paamelding))) return json(400, { ok: false, error: "Fant ikke påmeldingen" });
      for (let left = 6; ; left--) {
        const o = (await d.db("clubkey_nettside_bestill", { p_slug: text(body.slug), p_type: kurs ? "kurs" : "paamelding", p_ref: kurs ? body.kurs : body.paamelding, p_ip: ipOf(req) })) as { ok: true; id: string; nokkel: string; domene: string | null } | Rejected;
        if (!o.ok) return json(400, { ok: false, error: o.error });
        const site = siteUrl(text(body.retur), o.domene, d.origins);
        if (!site) return json(400, { ok: false, error: "Betalingen må startes fra klubbens egen nettside" });
        const res = await start(d, { slug: body.slug, bestilling: o.id, nokkel: o.nokkel }, site);
        // Bestillingen finnes, vi fikk den nettopp. Da har et annet kall byttet nøkkelen imens, og vi henter en ny.
        if (left > 1 && res.status === 400 && ((await res.clone().json()) as Rejected).error === GONE) {
          await d.wait(100 + Math.random() * 700);
          continue;
        }
        return res;
      }
    }
    if (body.action === "ai-abo") return await subscribe(d, body, ipOf(req));
    if (body.action === "ai-sjekk" || body.action === "ai-si-opp") {
      const mine = (await d.db("clubkey_ai_abo_mine", { p_slug: text(body.slug), p_nokler: keysOf(body) })) as Subscription[];
      if (body.action === "ai-si-opp") {
        const going = mine.filter((a) => a.stripe_abo && (a.status === "aktiv" || a.status === "feilet"));
        if (!going.length) return json(400, { ok: false, error: "Fant ikke abonnementet" });
        // Løper ut måneden som er betalt. Er kortet avvist, er det ingenting å vente på.
        for (const a of going) await (a.status === "feilet" ? cancelNow(d, a) : stripe(d, a.konto, `subscriptions/${encodeURIComponent(a.stripe_abo!)}`, { cancel_at_period_end: "true" }, undefined, EMBED_VERSION));
      }
      await syncSubscriptions(d, mine);
      return json(200, { ok: true });
    }
    if (body.action === "abonnementer") {
      await syncSubscriptions(d, (await d.db("clubkey_ai_abo_sjekk", { p_live: /^(sk|rk)_live_/.test(d.key) })) as Subscription[]);
      return json(200, { ok: true });
    }
    if (body.action === "butikk") {
      if (!returnUrl(text(body.retur), d.origins)) return json(400, { ok: false, error: "Ugyldig returadresse" });
      // Prisene og lageret sjekkes i databasen. Beløpet er bare det kunden så, og må være likt.
      const o = (await d.db("golf_butikk_bestill", {
        p_slug: text(body.slug), p_sted: body.sted === "safegolf" ? "safegolf" : "clubkey", p_linjer: body.linjer ?? null, p_belop_ore: Number.isInteger(body.belop_ore) ? body.belop_ore : null,
        p_anledning: text(body.anledning), p_hentes: Number.isFinite(Date.parse(text(body.hentes))) ? text(body.hentes) : null,
        p_navn: text(body.navn), p_telefon: text(body.telefon), p_epost: text(body.epost), p_betal: true, p_ip: ipOf(req),
        // Økten til kunden, bare for medlemspris. Databasen avgjør om klubben har bekreftet medlemskapet.
        ...(text(body.okt) ? { p_okt_hash: await sha256(text(body.okt)) } : {}),
      })) as { ok: true; id: string; nokkel: string } | Rejected;
      if (!o.ok) return json(400, { ok: false, error: o.error });
      const keys = { id: o.id, nokkel: o.nokkel };
      try {
        const res = await start(d, { ...body, bestilling: o.id, nokkel: o.nokkel });
        return json(res.status, { ...((await res.json()) as object), ...keys });
      } catch (e) {
        // Bestillingen finnes, og varene er holdt av. Appen må få nøkkelen, så kunden kan betale den i stedet for å lage en ny.
        console.error("[clubkey-betaling] butikk", o.id, (e as Error).message);
        return json(502, { ok: false, error: "Betalingen kunne ikke åpnes. Bestillingen ligger under Bookinger, prøv å betale den der.", ...keys });
      }
    }
    if (body.action === "pakke") {
      if (!UUID.test(text(body.pakke)) || !returnUrl(text(body.retur), d.origins)) return json(400, { ok: false, error: "Ukjent pakke" });
      // Bare for medlemmer: databasen finner personen fra økten, og avgjør medlemskap, pris og om det er flere igjen.
      const o = (await d.db("clubkey_pakke_bestill", {
        p_slug: text(body.slug), p_okt_hash: await sha256(text(body.okt)), p_pakke: body.pakke, p_belop_ore: Number.isInteger(body.belop_ore) ? body.belop_ore : null, p_endret: text(body.versjon), p_straks: body.straks === true,
      })) as { ok: true; id: string; nokkel: string } | Rejected;
      if (!o.ok) return json(400, { ok: false, error: o.error });
      const res = await start(d, { ...body, bestilling: o.id, nokkel: o.nokkel });
      return json(res.status, { ...((await res.json()) as object), id: o.id, nokkel: o.nokkel });
    }
    if (body.action === "avbryt") {
      // Kunden gikk tilbake fra Stripe uten å betale. Steng betalingssiden, så varene blir ledige med en gang.
      const id = UUID.test(text(body.bestilling)) ? await d.db("clubkey_betaling_min", { p_slug: text(body.slug), p_bestilling: body.bestilling, p_nokkel: text(body.nokkel) }) : null;
      const p = id ? await get(d, text(id)) : null;
      if (!p) return json(200, { ok: true });
      if (p.okt) {
        // Er den nettopp betalt, sier Stripe nei, og settle fører betalingen.
        await stripe(d, p.konto, `checkout/sessions/${encodeURIComponent(p.okt)}/expire`, {}).catch((e: unknown) => {
          if (!(e instanceof StripeError)) throw e;
        });
      }
      return json(200, { ok: true, status: (await settle(d, p)).status });
    }
    if (body.action === "status") {
      const p = UUID.test(text(body.betaling)) ? await get(d, text(body.betaling)) : null;
      if (!p) return json(404, { ok: false, error: "Fant ikke betalingen" });
      return json(200, { ok: true, status: (await settle(d, p)).status, bestilling_id: p.bestilling_id, ordrenr: p.merke?.ordrenummer });
    }
    if (body.action === "avbestill") {
      if (!UUID.test(text(body.bestilling))) return json(400, { ok: false, error: "Fant ikke bookingen" });
      const r = (await d.db("clubkey_betaling_avbestill", { p_slug: text(body.slug), p_bestilling: body.bestilling, p_nokkel: text(body.nokkel) })) as { ok: true; betaling_id: string } | Rejected;
      if (!r.ok) return json(400, { ok: false, error: r.error });
      const p = await get(d, r.betaling_id);
      return json(200, { ok: true, status: p ? (await settle(d, p)).status : "refunderes" });
    }
    return json(400, { ok: false, error: "Ukjent handling" });
  } catch (e) {
    console.error("[clubkey-betaling]", (e as Error).message);
    return json(502, { ok: false, error: "Betalingen kunne ikke behandles akkurat nå. Prøv igjen om litt." });
  }
}
