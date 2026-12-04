/**
 * Leser miljøvariabler ett sted. NEXT_PUBLIC_* bakes inn ved bygg.
 *
 * Demoen kjører helt uten miljøvariabler: uten Supabase-URL og -nøkkel er appen i demomodus, på
 * mock-tjenester, og viser «Demodata». NEXT_PUBLIC_DEMO_MODE=true tvinger demomodus også når Supabase er satt.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const env = {
  supabaseUrl,
  supabaseAnonKey,
  demoMode: process.env.NEXT_PUBLIC_DEMO_MODE === "true" || !supabaseUrl || !supabaseAnonKey,
} as const;
