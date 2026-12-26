/** Kall til Syntriq-portalen (Supabase RPC). Bare fetch, så det virker likt på web og i en Capacitor-app. */
export type Rpc = (fn: string, args: object, opts?: { keepalive?: boolean }) => Promise<unknown>;

/** Portalen svarte ikke, eller avviste kallet. Årsaken vises aldri rått til brukeren. */
export class PortalUnavailable extends Error {}

/** Serverfunksjonen for betaling (supabase/functions/clubkey-betaling). Avslag kommer som `{ ok: false, error }`. */
export type PayApi = (body: object) => Promise<Record<string, unknown>>;

/** Portalens egne endepunkter: øvelsene fra proen (api/_lib/ovelser-handler.js) og AI-treneren (ai-trener-handler.js). Nøklene til kjøpene er tilgangen. */
export function createPortalApi(portal: string, path: "ovelser" | "ai-trener", doFetch: typeof fetch = (...a) => fetch(...a)): PayApi {
  return async (body) => {
    try {
      const res = await doFetch(`${portal}/api/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
      return (await res.json()) as Record<string, unknown>;
    } catch {
      throw new PortalUnavailable(path);
    }
  };
}

export function createPayApi(url: string, key: string, doFetch: typeof fetch = (...a) => fetch(...a)): PayApi {
  return async (body) => {
    try {
      const res = await doFetch(`${url}/functions/v1/clubkey-betaling`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: key },
        body: JSON.stringify(body),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      });
      return (await res.json()) as Record<string, unknown>;
    } catch {
      throw new PortalUnavailable("betaling");
    }
  };
}

/**
 * Kallene er anonyme for portalen: ingen informasjonskapsler, ingen innlogging, ingen henvisningsadresse.
 * Skal det en dag sendes en brukers innlogging til bookingen, lag en EGEN klient. Aldri i denne: SafeGolf bruker den.
 */
export function createRpc(url: string, key: string, doFetch: typeof fetch = (...a) => fetch(...a)): Rpc {
  return async (fn, args, opts) => {
    let res: Response;
    try {
      res = await doFetch(`${url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: key },
        body: JSON.stringify(args),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
        keepalive: opts?.keepalive,
      });
    } catch {
      throw new PortalUnavailable(fn);
    }
    if (!res.ok) throw new PortalUnavailable(`${fn}: ${res.status}`);
    const text = await res.text();
    return text ? (JSON.parse(text) as unknown) : null;
  };
}
