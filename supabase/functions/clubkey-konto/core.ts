/**
 * Innlogging i Clubkey med Google og Apple. Ren logikk over fetch, uten Deno, så den testes i Vitest (core.test.ts).
 *
 * Medlemmene er ALDRI brukere i portalen: kontoen ligger i egne tabeller (supabase/syntriq/clubkey-konto-2026-12-22.sql).
 * Gangen: appen ber om en adresse (`start`) → Google/Apple → hit (`/google`, `/apple`) → tilbake til appen med en
 * engangskode, som bare telefonen som startet kan bytte i en økt (`fullfor`). Databasen får bare hasher, og nøklene til
 * bookingene krypteres her, med en hemmelighet databasen ikke har.
 *
 * Har man vært inne før, kan man slå på Face ID eller fingeravtrykk (passkey.ts, clubkey-konto-passnokkel-2026-12-28.sql).
 *
 * SafeGolf: denne funksjonen skal aldri ta imot eller sende noe om posisjon.
 */
import { newChallenge, readLogin, readRegistration, rpId, verifyLogin } from "./passkey.ts";

export type Provider = "google" | "apple";
export interface Deps {
  db: (fn: string, args: object) => Promise<unknown>;
  fetch: typeof fetch;
  /** Adressen til denne funksjonen, slik den er registrert hos Google og Apple. */
  selfUrl: string;
  origins: string[];
  /** Krypterer nøklene. Minst 32 tegn, ellers er innloggingen av. */
  secret: string;
  google: { id: string; secret: string };
  /** `key` er innholdet i .p8-filen fra Apple. */
  apple: { id: string; team: string; keyId: string; key: string };
  /** Face ID og fingeravtrykk. Slås på når SQL-en er kjørt. */
  passkeys: boolean;
  now: () => number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9-]{1,60}$/;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, apikey", "access-control-allow-methods": "POST, OPTIONS" };
const json = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });
const no = (status: number, error: string) => json(status, { ok: false, error });
const text = (v: unknown) => (typeof v === "string" ? v : "");
const enc = new TextEncoder();

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (b: Uint8Array) => b64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function aesKey(secret: string) {
  const raw = await crypto.subtle.importKey("raw", enc.encode(secret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(), info: enc.encode("clubkey-konto") }, raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
/** `bind` låser teksten til raden den hører til, så den ikke kan flyttes til en annen. */
export async function seal(secret: string, value: string, bind: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(bind) }, await aesKey(secret), enc.encode(value));
  return `${b64(iv)}.${b64(new Uint8Array(c))}`;
}
export async function open(secret: string, sealed: string, bind: string): Promise<string | null> {
  try {
    const [iv, c] = sealed.split(".");
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv!), additionalData: enc.encode(bind) }, await aesKey(secret), unb64(c!)));
  } catch {
    return null;
  }
}

const NUMBER_FIELDS = ["carry", "total", "side", "speed", "launch", "spin"];
/** Tallene per kølle, uten alt annet. Null når det ikke er køller i det hele tatt. */
export function clubNumbers(v: unknown): Record<string, Record<string, number>> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: Record<string, Record<string, number>> = {};
  for (const [id, raw] of Object.entries(v).slice(0, 20)) {
    if (!/^[A-Za-z0-9]{1,3}$/.test(id) || !raw || typeof raw !== "object") continue;
    const n = NUMBER_FIELDS.flatMap((f) => {
      const x = (raw as Record<string, unknown>)[f];
      return typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 100_000 ? [[f, Math.round(x * 1000) / 1000] as const] : [];
    });
    if (n.length) out[id] = Object.fromEntries(n);
  }
  return out;
}

/** Kallene til lommeboka, med bare de feltene hvert av dem trenger. null = ikke lommeboka, `args: null` = ugyldig. */
export function walletCall(b: Record<string, unknown>): { fn: string; args: object | null } | null {
  const id = (v: unknown) => (UUID.test(text(v)) ? text(v).toLowerCase() : null);
  const time = (v: unknown) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(text(v)) && !Number.isNaN(Date.parse(text(v))) ? text(v) : null);
  const [bestilling, nokkel] = [id(b.bestilling), /^[\w-]{16,200}$/.test(text(b.nokkel)) ? text(b.nokkel) : null];
  if (b.action === "lommebok") return { fn: "clubkey_lommebok", args: {} };
  const produkt = id(b.produkt);
  if (b.action === "tilgode_botte") return { fn: "clubkey_tilgode_botte", args: produkt ? { p_produkt: produkt } : null };
  if (b.action === "tilgode_betal") return { fn: "clubkey_tilgode_betal", args: bestilling && nokkel ? { p_bestilling: bestilling, p_nokkel: nokkel } : null };
  if (b.action === "pakke_refusjon") {
    const [kjop, belop] = [id(b.kjop), Number.isInteger(b.belop_ore) && (b.belop_ore as number) > 0 ? b.belop_ore : null];
    const valid = kjop && (b.gjor === "se" || b.gjor === "trekk" || (b.gjor === "be" && belop));
    return { fn: "clubkey_pakke_refusjon", args: valid ? { p_kjop: kjop, p_gjor: b.gjor, p_belop_ore: b.gjor === "be" ? belop : null } : null };
  }
  if (b.action !== "tilgode_tid") return null;
  const [post, starter, slutter] = [id(b.post), time(b.starter), time(b.slutter)];
  const p = "bestilling" in b ? (bestilling && nokkel ? { bestilling, nokkel } : null) : post && starter && slutter ? { post, starter, slutter } : null;
  return { fn: "clubkey_tilgode_tid", args: p && { p } };
}

/** Det som kan gjøres i Klubbonus, med bare de feltene hver handling trenger. null = ugyldig. */
export function bonusData(handling: unknown, raw: unknown): object | null {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const quiz = text(p.quiz).toLowerCase();
  if (handling === "hent" || handling === "bli_med" || handling === "meld_av" || handling === "trekk_samtykke") return {};
  if (handling === "samtykke") return Number.isInteger(p.versjon) ? { versjon: p.versjon } : null;
  if (handling === "slett_runder") return p.id === undefined ? {} : UUID.test(text(p.id)) ? { id: p.id } : null;
  // Bare bane, dato, starttid i hel time og antall hull. Alt annet appen måtte sende, blir borte her.
  if (handling === "runde") {
    const whole = (v: unknown, from: number, to: number) => Number.isInteger(v) && (v as number) >= from && (v as number) <= to;
    return UUID.test(text(p.bane)) && /^\d{4}-\d\d-\d\d$/.test(text(p.dag)) && whole(p.time, 0, 23) && whole(p.hull, 1, 18) ? { bane: p.bane, dag: p.dag, time: p.time, hull: p.hull } : null;
  }
  if (handling === "innsjekk") return /^[0-9a-f]{20}$/.test(text(p.kode)) ? { kode: p.kode } : null;
  if (handling === "kupong") return UUID.test(text(p.kupong)) ? { kupong: p.kupong } : null;
  if (!UUID.test(quiz)) return null;
  if (handling === "quiz") return { quiz };
  if (handling === "svar") return Array.isArray(p.svar) && p.svar.length <= 30 && p.svar.every((x) => Number.isInteger(x) && x >= 0 && x < 10) ? { quiz, svar: p.svar } : null;
  return null;
}

/** Bare innloggingssiden på våre egne adresser, ellers kunne engangskoden havnet på et fremmed nettsted. */
export function returnUrl(raw: string, origins: string[]): string | null {
  try {
    const u = new URL(raw);
    return origins.includes(u.origin) && /^\/[a-z0-9-]+\/logg-inn$/.test(u.pathname) ? u.origin + u.pathname : null;
  } catch {
    return null;
  }
}

export function providers(d: Deps): Provider[] {
  if (d.secret.length < 32) return [];
  const list: Provider[] = [];
  if (d.apple.id && d.apple.team && d.apple.keyId && d.apple.key) list.push("apple");
  if (d.google.id && d.google.secret) list.push("google");
  return list;
}

/** Apple bruker en kortlivet signert nøkkel (ES256) i stedet for et fast passord. */
async function clientSecret(d: Deps, p: Provider): Promise<string> {
  if (p === "google") return d.google.secret;
  const der = unb64(d.apple.key.replace(/-----[^-]+-----|\\n|\s/g, ""));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (o: object) => b64url(enc.encode(JSON.stringify(o)));
  const iat = Math.floor(d.now() / 1000);
  const body = `${part({ alg: "ES256", kid: d.apple.keyId })}.${part({ iss: d.apple.team, iat, exp: iat + 300, aud: "https://appleid.apple.com", sub: d.apple.id })}`;
  return `${body}.${b64url(new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(body))))}`;
}

const TOKEN_URL = { google: "https://oauth2.googleapis.com/token", apple: "https://appleid.apple.com/auth/token" };
const post = (d: Deps, url: string, form: Record<string, string>) =>
  d.fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(form).toString() });

export function authorizeUrl(d: Deps, p: Provider, state: string, nonce: string): string {
  const u = new URL(p === "google" ? "https://accounts.google.com/o/oauth2/v2/auth" : "https://appleid.apple.com/auth/authorize");
  const q: Record<string, string> = { client_id: d[p].id, redirect_uri: `${d.selfUrl}/${p}`, response_type: "code", state, nonce };
  // Apple gir navn og e-post bare med form_post.
  Object.assign(q, p === "google" ? { scope: "openid email profile", prompt: "select_account" } : { scope: "name email", response_mode: "form_post" });
  u.search = new URLSearchParams(q).toString().replace(/\+/g, "%20");
  return u.toString();
}

/**
 * Hvem det er. id_token kommer rett fra Google/Apple over TLS (aldri via nettleseren), så avsenderen er kjent
 * (OpenID Connect Core 3.1.3.7 nr. 6). Mottaker, utsteder, tid og nonce sjekkes her.
 */
async function identify(d: Deps, p: Provider, code: string, nonce: string) {
  const res = await post(d, TOKEN_URL[p], { grant_type: "authorization_code", code, client_id: d[p].id, client_secret: await clientSecret(d, p), redirect_uri: `${d.selfUrl}/${p}` });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(`${p} svarte ${res.status} ${text(body.error)}`);
  const payload = text(body.id_token).split(".")[1] ?? "";
  const c = JSON.parse(new TextDecoder().decode(unb64(payload.replace(/-/g, "+").replace(/_/g, "/")))) as Record<string, unknown>;
  const issuers = p === "google" ? ["https://accounts.google.com", "accounts.google.com"] : ["https://appleid.apple.com"];
  if (!issuers.includes(text(c.iss)) || c.aud !== d[p].id || !(Number(c.exp) * 1000 > d.now()) || c.nonce !== nonce || !text(c.sub)) throw new Error(`${p}: ugyldig id_token`);
  const verified = c.email_verified === true || c.email_verified === "true";
  return { sub: text(c.sub), email: verified ? text(c.email) : "", name: text(c.name), refresh: p === "apple" ? text(body.refresh_token) : "" };
}

/** Navnet Apple sender med første gang. Kommer via nettleseren, så det er bare et forslag til visning. */
function appleName(raw: string): string {
  try {
    const n = (JSON.parse(raw) as { name?: { firstName?: unknown; lastName?: unknown } }).name;
    return `${text(n?.firstName)} ${text(n?.lastName)}`.trim();
  } catch {
    return "";
  }
}

const plain = (status: number, msg: string) => new Response(msg, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

async function callback(req: Request, d: Deps, p: Provider): Promise<Response> {
  const q = p === "apple" ? new URLSearchParams(await req.text()) : new URL(req.url).searchParams;
  const stateHash = await sha256(q.get("state") ?? "");
  const login = (await d.db("clubkey_konto_tilbake", { p_state_hash: stateHash, p_leverandor: p })) as { nonce: string; retur: string } | null;
  if (!login) return plain(400, "Innloggingen er utløpt. Gå tilbake til Clubkey og prøv igjen.");
  // Etter # sendes ikke til noen server, så engangskoden havner ikke i logger.
  const back = (hash: string) => new Response(null, { status: 303, headers: { location: `${login.retur}#${hash}`, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  if (!q.get("code")) return back("feil=avbrutt");
  try {
    const who = await identify(d, p, q.get("code")!, login.nonce);
    const code = random();
    const ok = await d.db("clubkey_konto_godkjent", {
      p_state_hash: stateHash,
      p_leverandor: p,
      p_subjekt: who.sub,
      p_navn: who.name || appleName(q.get("user") ?? ""),
      p_epost: who.email,
      p_apple_token: who.refresh ? await seal(d.secret, who.refresh, "apple") : null,
      p_kode_hash: await sha256(code),
    });
    return back(ok === true ? `kode=${code}` : "feil=feilet");
  } catch (e) {
    console.error("[clubkey-konto]", (e as Error).message);
    return back("feil=feilet");
  }
}

async function sync(d: Deps, tokenHash: string, raw: unknown): Promise<Response> {
  const added = [];
  for (const b of (Array.isArray(raw) ? raw : []).slice(0, 100) as Record<string, unknown>[]) {
    const [slug, id, key] = [text(b?.slug), text(b?.id), text(b?.nokkel)];
    if (SLUG.test(slug) && UUID.test(id) && key && key.length <= 200) added.push({ slug, id, nokkel_hash: await sha256(key), kryptert: await seal(d.secret, key, id) });
  }
  const r = (await d.db("clubkey_konto_synk", { p_token_hash: tokenHash, p_nye: added })) as { profil: object; bookinger: { slug: string; id: string; kryptert: string }[] } | null;
  if (!r) return no(401, "Du er logget ut");
  const list = await Promise.all(r.bookinger.map(async (b) => ({ slug: b.slug, id: b.id, nokkel: await open(d.secret, b.kryptert, b.id) })));
  return json(200, { ok: true, profil: r.profil, bookinger: list.filter((b) => b.nokkel !== null) });
}

async function remove(d: Deps, tokenHash: string): Promise<Response> {
  const r = (await d.db("clubkey_konto_slett", { p_token_hash: tokenHash })) as { apple: string[] } | null;
  if (!r) return no(401, "Du er logget ut");
  // Kontoen er slettet. Apple krever at tilgangen også trekkes tilbake hos dem.
  for (const sealed of r.apple) {
    const token = await open(d.secret, sealed, "apple");
    if (!token) continue;
    try {
      const res = await post(d, "https://appleid.apple.com/auth/revoke", { client_id: d.apple.id, client_secret: await clientSecret(d, "apple"), token, token_type_hint: "refresh_token" });
      if (!res.ok) console.error("[clubkey-konto] Apple trakk ikke tilbake tilgangen:", res.status);
    } catch (e) {
      console.error("[clubkey-konto] Apple trakk ikke tilbake tilgangen:", (e as Error).message);
    }
  }
  return json(200, { ok: true });
}

/** Face ID, fingeravtrykk eller skjermlås. Første gang må man være logget inn. */
async function passkey(req: Request, d: Deps, body: Record<string, unknown>): Promise<Response> {
  const wrong = () => no(400, "Det gikk ikke. Prøv igjen, eller logg inn med Google.");
  if (body.action === "passnokkel_start") {
    const rp = rpId(text(body.side), d.origins);
    if (!rp) return no(400, "Innloggingen kunne ikke startes");
    const challenge = newChallenge();
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim();
    const okt = text(body.okt);
    const r = (await d.db("clubkey_konto_passnokkel_start", { p_hash: await sha256(challenge), p_token_hash: okt ? await sha256(okt) : null, p_ip: ip })) as { feil?: string; konto: string | null; navn: string | null; nokler: string[] } | null;
    if (!r) return no(401, "Du er logget ut");
    if (r.feil) return no(429, "For mange forsøk. Prøv igjen om en time.");
    return json(200, { ok: true, utfordring: challenge, rp, ...(okt ? { konto: r.konto, navn: r.navn, nokler: r.nokler } : {}) });
  }
  if (body.action === "passnokkel_ny") {
    const k = await readRegistration(body, d.origins);
    if (!k) return wrong();
    const ok = await d.db("clubkey_konto_passnokkel_ny", { p_hash: await sha256(k.challenge), p_token_hash: await sha256(text(body.okt)), p_id: k.id, p_nokkel: k.key, p_algoritme: k.alg });
    return ok === true ? json(200, { ok: true }) : wrong();
  }
  if (body.action === "passnokkel_inn") {
    const login = readLogin(body, d.origins);
    if (!login) return wrong();
    const key = (await d.db("clubkey_konto_passnokkel_hent", { p_hash: await sha256(login.challenge), p_id: login.id })) as { nokkel: string; algoritme: number } | null;
    const count = key && (await verifyLogin(login, body, key));
    if (count === null) return wrong();
    const token = random();
    const profil = await d.db("clubkey_konto_passnokkel_inn", { p_id: login.id, p_teller: count, p_token_hash: await sha256(token) });
    return profil ? json(200, { ok: true, okt: token, profil }) : wrong();
  }
  return no(400, "Ukjent handling");
}

export async function handle(req: Request, d: Deps): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const path = new URL(req.url).pathname.split("/").pop();
  try {
    if (path === "google" && req.method === "GET") return await callback(req, d, "google");
    if (path === "apple" && req.method === "POST") return await callback(req, d, "apple");
    if (req.method !== "POST") return no(405, "Metoden er ikke tillatt");
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.action === "status") return json(200, { ok: true, leverandorer: providers(d), passnokkel: d.passkeys && d.secret.length >= 32 });
    if (d.secret.length < 32) return no(503, "Innlogging er ikke satt opp ennå");

    if (body.action === "start") {
      const p = providers(d).find((x) => x === body.leverandor);
      const retur = returnUrl(text(body.retur), d.origins);
      if (!p || !retur || !/^[0-9a-f]{64}$/.test(text(body.utfordring))) return no(400, "Innloggingen kunne ikke startes");
      const [state, nonce] = [random(), random()];
      const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]!.trim();
      const ok = await d.db("clubkey_konto_start", { p_state_hash: await sha256(state), p_leverandor: p, p_nonce: nonce, p_utfordring: body.utfordring, p_retur: retur, p_ip: ip });
      return ok === true ? json(200, { ok: true, url: authorizeUrl(d, p, state, nonce) }) : no(429, "For mange forsøk. Prøv igjen om en time.");
    }
    if (body.action === "fullfor") {
      const token = random();
      const profil = await d.db("clubkey_konto_fullfor", { p_kode_hash: await sha256(text(body.kode)), p_utfordring: await sha256(text(body.bevis)), p_token_hash: await sha256(token) });
      return profil ? json(200, { ok: true, okt: token, profil }) : no(400, "Innloggingen er utløpt. Prøv igjen.");
    }

    if (typeof body.action === "string" && body.action.startsWith("passnokkel_")) return d.passkeys ? await passkey(req, d, body) : no(503, "Face ID og fingeravtrykk er ikke slått på ennå");

    // Pakkene i butikken. Uten økt svarer databasen bare med hvor mange medlemmene kan velge mellom.
    if (body.action === "pakker") {
      if (!SLUG.test(text(body.klubb))) return no(400, "Ugyldig forespørsel");
      return json(200, { ok: true, pakker: await d.db("clubkey_pakker", { p_token_hash: text(body.okt) ? await sha256(text(body.okt)) : null, p_slug: body.klubb }) });
    }

    const tokenHash = await sha256(text(body.okt));
    if (body.action === "synk") return await sync(d, tokenHash, body.bookinger);
    if (body.action === "klubber") {
      const ok = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 20 && v.every((x) => SLUG.test(text(x)));
      // `portal`: de samme klubbene med portalens navn. Hver av dem får en forespørsel om å bekrefte medlemskapet.
      const [k, portal] = [body.klubber, body.portal];
      if (!ok(k) || (portal !== undefined && !ok(portal))) return no(400, "Ugyldige klubber");
      const profil = await d.db("clubkey_konto_klubber", { p_token_hash: tokenHash, p_klubber: k, ...(portal ? { p_portal: portal } : {}) });
      return profil ? json(200, { ok: true, profil }) : no(401, "Du er logget ut");
    }
    // TrackMan-tallene per kølle. Bare tall slipper gjennom, og de sendes aldri videre herfra.
    if (body.action === "trackman") {
      const endret = body.endret;
      const lagre = typeof endret === "number" && Number.isFinite(endret) && endret > 0 && endret < 8e15;
      const koller = lagre ? clubNumbers(body.koller) : null;
      if (lagre && !koller) return no(400, "Ugyldige tall");
      const r = await d.db("clubkey_konto_trackman", { p_token_hash: tokenHash, p_koller: koller, p_endret: lagre ? new Date(endret).toISOString() : null });
      return r ? json(200, { ok: true, ...(r as object) }) : no(401, "Du er logget ut");
    }
    // Klubbonus: databasen teller, retter quizen og deler ut premiene. Appen kan aldri si at noe er gjort.
    if (body.action === "bonus") {
      const data = bonusData(body.handling, body.data);
      if (!data || !SLUG.test(text(body.klubb))) return no(400, "Ugyldig forespørsel");
      const r = await d.db("clubkey_maal", { p_token_hash: tokenHash, p_slug: body.klubb, p_handling: body.handling, p: data });
      return r ? json(200, { ok: true, bonus: r }) : no(401, "Du er logget ut");
    }
    // Lommeboka: databasen regner ut saldoen og bestemmer hva som trekkes. Appen kan bare si hvilken time eller bøtte det gjelder.
    const w = walletCall(body);
    if (w) {
      if (!w.args || !SLUG.test(text(body.klubb))) return no(400, "Ugyldig forespørsel");
      const r = (await d.db(w.fn, { p_token_hash: tokenHash, p_slug: body.klubb, ...w.args })) as { ok?: boolean; error?: string } | null;
      if (!r) return no(401, "Du er logget ut");
      return r.ok === false ? no(409, r.error ?? "Det gikk ikke. Prøv igjen.") : json(200, { ok: true, svar: r });
    }
    if (body.action === "loggut") {
      await d.db("clubkey_konto_loggut", { p_token_hash: tokenHash });
      return json(200, { ok: true });
    }
    if (body.action === "slett") return await remove(d, tokenHash);
    return no(400, "Ukjent handling");
  } catch (e) {
    console.error("[clubkey-konto]", (e as Error).message);
    return no(502, "Innloggingen virker ikke akkurat nå. Prøv igjen om litt.");
  }
}
