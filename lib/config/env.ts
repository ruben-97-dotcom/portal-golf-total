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
  /**
   * Syntriq-portalen (Supabase). Den publiserbare nøkkelen er laget for å ligge i klienten; tilgangen styres av
   * databasen. Brukes bare av klubber med `syntriq` i konfigurasjonen, også når resten av appen er i demomodus.
   */
  syntriqUrl: process.env.NEXT_PUBLIC_SYNTRIQ_URL || "https://mwbhevrybjlhzgsyrrwy.supabase.co",
  syntriqKey: process.env.NEXT_PUBLIC_SYNTRIQ_KEY || "sb_publishable_Zm8PP9Wio3pFpbD3ky9ZMA_h8gMihRf",
  /** Kundeportalens server: øvelsene fra proen (/api/ovelser i portal-syntriq). */
  syntriqPortal: process.env.NEXT_PUBLIC_SYNTRIQ_PORTAL || "https://portal.syntriq.no",
  /** Adressen til vår server for /api/vaer. Tom på web (samme server); full adresse i Capacitor-appen. */
  apiBase: process.env.NEXT_PUBLIC_API_BASE ?? "",
  /** Fast demovær (den frittstående demofilen har ingen server). Ellers ekte vær fra Yr, også i demomodus. */
  weatherDemo: process.env.NEXT_PUBLIC_WEATHER_DEMO === "true",
} as const;
