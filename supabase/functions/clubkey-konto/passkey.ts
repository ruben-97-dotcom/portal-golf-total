/**
 * Passnøkler (WebAuthn): Face ID, fingeravtrykk eller skjermlåsen. Ren kontroll av svarene fra telefonen, uten nett.
 * Nøkkelen lages av telefonen, og bare den offentlige delen kommer hit. Testes i core.test.ts.
 */
const enc = new TextEncoder();
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const digest = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource));

export const KEY_ID = /^[A-Za-z0-9_-]{16,1366}$/;
const ES256 = -7;
const RS256 = -257;

export const newChallenge = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

/** Domenet nøkkelen hører til: clubkey.no gjelder for både www.clubkey.no og clubkey.no. */
export function rpId(origin: string, origins: string[]): string | null {
  return origins.includes(origin) ? new URL(origin).hostname.replace(/^www\./, "") : null;
}

/** Det telefonen signerte. Utfordringen må slås opp av den som kaller. null = ikke fra en av våre sider. */
function clientData(raw: unknown, type: string, origins: string[]) {
  try {
    const bytes = unb64url(String(raw));
    const c = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    const rp = rpId(String(c.origin), origins);
    if (c.type !== type || !rp || c.crossOrigin === true || typeof c.challenge !== "string" || !c.challenge) return null;
    return { bytes, challenge: c.challenge, rp };
  } catch {
    return null;
  }
}

const importKey = (spki: string, alg: number) =>
  crypto.subtle.importKey("spki", unb64url(spki) as BufferSource, alg === ES256 ? { name: "ECDSA", namedCurve: "P-256" } : { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);

/** En ny nøkkel. Den legges bare i kontoen til den som alt er logget inn, så den offentlige nøkkelen tas som telefonen oppgir den. */
export async function readRegistration(p: Record<string, unknown>, origins: string[]) {
  const c = clientData(p.klientdata, "webauthn.create", origins);
  const [id, key, alg] = [String(p.id ?? ""), String(p.nokkel ?? ""), p.algoritme];
  if (!c || !KEY_ID.test(id) || !/^[A-Za-z0-9_-]{40,2000}$/.test(key) || (alg !== ES256 && alg !== RS256)) return null;
  try {
    await importKey(key, alg);
  } catch {
    return null;
  }
  return { challenge: c.challenge, id, key, alg };
}

/** Innlogging, før nøkkelen er hentet. */
export function readLogin(p: Record<string, unknown>, origins: string[]) {
  const c = clientData(p.klientdata, "webauthn.get", origins);
  const id = String(p.id ?? "");
  return c && KEY_ID.test(id) ? { ...c, id } : null;
}

/** ECDSA kommer som DER, og WebCrypto vil ha r og s etter hverandre. */
function rawSignature(der: Uint8Array): Uint8Array | null {
  const out = new Uint8Array(64);
  let at = 2;
  if (der[0] !== 0x30 || der[1] !== der.length - 2) return null;
  for (const end of [32, 64]) {
    if (der[at] !== 0x02) return null;
    const len = der[at + 1]!;
    let n = der.subarray(at + 2, at + 2 + len);
    if (n.length !== len) return null;
    while (n.length > 32 && n[0] === 0) n = n.subarray(1);
    if (n.length > 32) return null;
    out.set(n, end - n.length);
    at += 2 + len;
  }
  return at === der.length ? out : null;
}

/** Kontrollerer signaturen. Svarer med telleren, eller null når noe ikke stemmer. */
export async function verifyLogin(login: { bytes: Uint8Array; rp: string }, p: Record<string, unknown>, key: { nokkel: string; algoritme: number }): Promise<number | null> {
  try {
    const auth = unb64url(String(p.autentisering));
    if (auth.length < 37) return null;
    const rp = await digest(enc.encode(login.rp));
    if (!rp.every((x, i) => x === auth[i])) return null;
    // Personen var der (1), og telefonen kjente igjen ansiktet, fingeren eller koden (4).
    if ((auth[32]! & 5) !== 5) return null;
    const signed = new Uint8Array([...auth, ...(await digest(login.bytes))]);
    const given = unb64url(String(p.signatur));
    const es = key.algoritme === ES256;
    const sig = es ? rawSignature(given) : given;
    if (!sig) return null;
    const ok = await crypto.subtle.verify(es ? { name: "ECDSA", hash: "SHA-256" } : "RSASSA-PKCS1-v1_5", await importKey(key.nokkel, key.algoritme), sig as BufferSource, signed as BufferSource);
    return ok ? new DataView(auth.buffer, auth.byteOffset).getUint32(33) : null;
  } catch {
    return null;
  }
}
