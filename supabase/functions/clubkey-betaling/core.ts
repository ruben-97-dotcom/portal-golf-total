/**
 * Betaling i Clubkey med Stripe Connect. Ren logikk over fetch, uten Deno, så den testes i Vitest (core.test.ts).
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
  okt: string | null;
  betalingsref: string | null;
  opprettet: number;
  tittel: string;
  klubb: string;
}
type Rejected = { ok: false; error: string };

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

async function get(d: Deps, id: string): Promise<Payment | null> {
  return (await d.db("clubkey_betaling_hent", { p_id: id })) as Payment | null;
}

async function refund(d: Deps, p: Payment, ref: string): Promise<"refunderes" | "refundert"> {
  try {
    await stripe(d, p.konto, "refunds", { payment_intent: ref, ...(p.gebyr_ore > 0 ? { refund_application_fee: "true" } : {}) }, `clubkey-refusjon-${p.betaling_id}`);
  } catch (e) {
    if (!(e instanceof StripeError && e.code === "charge_already_refunded")) {
      // Blir stående som «refunderes», og prøves på nytt neste gang noen spør om status.
      console.error("[clubkey-betaling] refusjon", p.betaling_id, (e as Error).message);
      return "refunderes";
    }
  }
  await d.db("clubkey_betaling_refundert", { p_konto: p.konto, p_betalingsref: ref });
  return "refundert";
}

/** Refunderer klubben selv i Stripe, beholder Stripe gebyret vårt. Da gir vi det tilbake. Trygg å kalle flere ganger. */
async function returnFee(d: Deps, fee: string): Promise<void> {
  const f = await stripe(d, null, `application_fees/${encodeURIComponent(fee)}`);
  if (Number(f.amount_refunded) < Number(f.amount)) await stripe(d, null, `application_fees/${encodeURIComponent(fee)}/refunds`, {}, `clubkey-gebyr-${fee}`);
}

/** Hva Stripe selv tok for betalingene, til regnskapet. Vårt eget gebyr er ikke med. Feiler én, prøves den igjen senere. */
async function collectFees(d: Deps): Promise<void> {
  const missing = (await d.db("clubkey_gebyr_mangler", { p_live: /^(sk|rk)_live_/.test(d.key) })) as { id: string; konto: string; betalingsref: string }[];
  for (const m of missing) {
    try {
      const pi = await stripe(d, m.konto, `payment_intents/${encodeURIComponent(m.betalingsref)}?expand[]=latest_charge.balance_transaction`);
      const bt = (pi.latest_charge as { balance_transaction?: { currency?: string; fee_details?: { type: string; amount: number }[] } | null } | null)?.balance_transaction;
      if (!bt?.fee_details || bt.currency !== "nok") continue;
      await d.db("clubkey_stripe_gebyr", { p_id: m.id, p_ore: bt.fee_details.reduce((sum, f) => sum + (f.type === "application_fee" ? 0 : f.amount), 0) });
    } catch (e) {
      console.error("[clubkey-betaling] stripe-gebyr", m.id, (e as Error).message);
    }
  }
}

/** Spør Stripe hva som har skjedd, og fører det. Trygg å kalle så mange ganger man vil. */
async function settle(d: Deps, p: Payment): Promise<{ status: Payment["status"]; url: string | null; innebygd?: Embed }> {
  if (p.status === "refunderes" && p.betalingsref) return { status: await refund(d, p, p.betalingsref), url: null };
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

/** Bare våre egne adresser, ellers kunne betalingen brukes til å sende folk til et fremmed nettsted. */
export function returnUrl(raw: string, origins: string[]): URL | null {
  try {
    const u = new URL(raw);
    return origins.includes(u.origin) && /^\/[a-z0-9-]+\/betaling$/.test(u.pathname) ? u : null;
  } catch {
    return null;
  }
}

async function start(d: Deps, body: Record<string, unknown>, retry = true): Promise<Response> {
  const back = returnUrl(text(body.retur), d.origins);
  if (!back) return json(400, { ok: false, error: "Ugyldig returadresse" });
  const p = (await d.db("clubkey_betaling_start", {
    p_slug: text(body.slug),
    p_bestilling: body.bestilling,
    p_nokkel: text(body.nokkel),
    p_live: /^(sk|rk)_live_/.test(d.key),
  })) as (Payment & { ok: true; ny: boolean }) | Rejected;
  if (!p.ok) return json(400, { ok: false, error: p.error });

  if (!p.ny) {
    const { status, ...way } = await settle(d, p);
    if (status === "avbrutt" && retry) return start(d, body, false);
    return json(200, { ok: true, status, ...way, betaling_id: p.betaling_id });
  }
  back.search = "";
  back.searchParams.set("id", p.betaling_id);
  const cancel = new URL(back);
  cancel.searchParams.set("avbrutt", "1");
  // Inne i appen (butikken i SafeGolf). Betalingsmåter som må ut av siden, f.eks. Vipps, sender kunden tilbake til samme adresse.
  const inside = body.innebygd === true && canEmbed(d);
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
      "metadata[betaling_id]": p.betaling_id,
      "payment_intent_data[metadata][betaling_id]": p.betaling_id,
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

async function webhook(d: Deps, req: Request): Promise<Response> {
  const payload = await req.text();
  if (!(await validSignature(payload, req.headers.get("stripe-signature") ?? "", d.webhookSecret, d.now()))) return json(400, { ok: false });
  const event = JSON.parse(payload) as { type?: string; account?: string; data?: { object?: Record<string, unknown> } };
  const o = event.data?.object ?? {};
  if (event.type?.startsWith("checkout.session.")) {
    const id = text((o.metadata as Record<string, unknown> | undefined)?.betaling_id);
    const p = UUID.test(id) ? await get(d, id) : null;
    if (p) await settle(d, p);
  } else if (event.type === "charge.refunded" && o.refunded === true && event.account && o.payment_intent) {
    await d.db("clubkey_betaling_refundert", { p_konto: event.account, p_betalingsref: o.payment_intent });
    // Bare gebyr på våre egne betalinger. Feiler det, svarer vi med feil, og Stripe sender meldingen på nytt.
    const fee = text(o.application_fee);
    if (fee && UUID.test(text((o.metadata as Record<string, unknown> | undefined)?.betaling_id))) await returnFee(d, fee);
  } else if (event.type === "account.updated" && /^acct_\w+$/.test(event.account ?? "")) {
    await d.db("clubkey_stripe_klar", { p_konto: event.account, p_klar: await accountReady(d, event.account!) });
  } else if (event.type === "account.application.deauthorized" && event.account) {
    await d.db("clubkey_stripe_klar", { p_konto: event.account, p_klar: false });
  }
  return json(200, { ok: true });
}

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { ok: false, error: "Metoden er ikke tillatt" });
  if (!d.key) return json(503, { ok: false, error: "Betaling er ikke satt opp ennå" });
  try {
    if (new URL(req.url).pathname.endsWith("/webhook")) return await webhook(d, req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    if (body.action === "gebyrer") {
      await collectFees(d);
      return json(200, { ok: true });
    }
    if (body.action === "start") {
      if (!UUID.test(text(body.bestilling))) return json(400, { ok: false, error: "Fant ikke bookingen" });
      return await start(d, body);
    }
    if (body.action === "baller") {
      if (!UUID.test(text(body.produkt)) || !returnUrl(text(body.retur), d.origins)) return json(400, { ok: false, error: "Ukjent produkt" });
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim();
      const o = (await d.db("clubkey_baller_bestill", { p_slug: text(body.slug), p_produkt_id: body.produkt, p_ip: ip })) as { ok: true; id: string; nokkel: string } | Rejected;
      if (!o.ok) return json(400, { ok: false, error: o.error });
      const res = await start(d, { ...body, bestilling: o.id, nokkel: o.nokkel });
      return json(res.status, { ...((await res.json()) as object), id: o.id, nokkel: o.nokkel });
    }
    if (body.action === "butikk") {
      if (!returnUrl(text(body.retur), d.origins)) return json(400, { ok: false, error: "Ugyldig returadresse" });
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim();
      // Prisene og lageret sjekkes i databasen. Beløpet er bare det kunden så, og må være likt.
      const o = (await d.db("golf_butikk_bestill", {
        p_slug: text(body.slug), p_sted: body.sted === "safegolf" ? "safegolf" : "clubkey", p_linjer: body.linjer ?? null, p_belop_ore: Number.isInteger(body.belop_ore) ? body.belop_ore : null,
        p_anledning: text(body.anledning), p_hentes: Number.isFinite(Date.parse(text(body.hentes))) ? text(body.hentes) : null,
        p_navn: text(body.navn), p_telefon: text(body.telefon), p_epost: text(body.epost), p_betal: true, p_ip: ip,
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
      return json(200, { ok: true, status: (await settle(d, p)).status, bestilling_id: p.bestilling_id });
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
