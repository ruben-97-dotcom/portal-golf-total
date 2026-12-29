// Serverfunksjonen for betaling i Clubkey (Supabase Edge Function, verify_jwt av: appen er anonym, og nøkkelen fra
// bookingen sjekkes i databasen). Hemmeligheter: STRIPE_CONNECT_KEY, STRIPE_CONNECT_WEBHOOK_SECRET.
// STRIPE_CONNECT_PUBLIC_KEY (pk_…) er offentlig, men settes samme sted. Uten den åpnes Stripe alltid som egen side.
import { handle } from "./core.ts";

const env = (k: string) => Deno.env.get(k) ?? "";
const url = env("SUPABASE_URL");
const service = env("SUPABASE_SERVICE_ROLE_KEY");
const key = env("STRIPE_CONNECT_KEY");

Deno.serve((req: Request) =>
  handle(req, {
    key,
    webhookSecret: env("STRIPE_CONNECT_WEBHOOK_SECRET"),
    publicKey: env("STRIPE_CONNECT_PUBLIC_KEY"),
    origins: [
      "https://www.clubkey.no",
      "https://clubkey.no",
      "https://clubkey-app.vercel.app",
      "https://portal-golf-total.vercel.app",
      ...(/_test_/.test(key) ? ["http://localhost:3000"] : []),
    ],
    fetch,
    now: () => Date.now(),
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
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
