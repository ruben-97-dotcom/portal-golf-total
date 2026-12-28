// Serverfunksjonen for innlogging i Clubkey (Supabase Edge Function, verify_jwt av: medlemmene er ikke brukere i portalen).
// Hemmeligheter: CLUBKEY_KONTO_SECRET (lang, tilfeldig, byttes aldri: den låser opp bookingene i kontoene),
// CLUBKEY_GOOGLE_ID, CLUBKEY_GOOGLE_SECRET, CLUBKEY_APPLE_ID, CLUBKEY_APPLE_TEAM, CLUBKEY_APPLE_KEY_ID, CLUBKEY_APPLE_KEY.
// CLUBKEY_PASSNOKKEL = true slår på Face ID og fingeravtrykk.
import { handle } from "./core.ts";

const env = (k: string) => (Deno.env.get(k) ?? "").trim();
const url = env("SUPABASE_URL");
const service = env("SUPABASE_SERVICE_ROLE_KEY");

Deno.serve((req: Request) =>
  handle(req, {
    selfUrl: `${url}/functions/v1/clubkey-konto`,
    origins: ["https://www.clubkey.no", "https://clubkey.no", "https://clubkey-app.vercel.app", "https://portal-golf-total.vercel.app"],
    secret: env("CLUBKEY_KONTO_SECRET"),
    google: { id: env("CLUBKEY_GOOGLE_ID"), secret: env("CLUBKEY_GOOGLE_SECRET") },
    apple: { id: env("CLUBKEY_APPLE_ID"), team: env("CLUBKEY_APPLE_TEAM"), keyId: env("CLUBKEY_APPLE_KEY_ID"), key: env("CLUBKEY_APPLE_KEY") },
    // «true» når clubkey-konto-passnokkel-2026-12-28.sql er kjørt.
    passkeys: env("CLUBKEY_PASSNOKKEL") === "true",
    fetch,
    now: () => Date.now(),
    db: async (fn, args) => {
      const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: service, authorization: `Bearer ${service}` },
        body: JSON.stringify(args),
      });
      const t = await res.text();
      if (!res.ok) throw new Error(`${fn}: ${res.status} ${t.slice(0, 200)}`);
      return t ? JSON.parse(t) : null;
    },
  }),
);
