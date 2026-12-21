import type { NextRequest } from "next/server";
import { roundCoord, type ForecastPayload, type MetTimestep } from "@/lib/domain/weather";

/**
 * Været fra MET Norway (Locationforecast 2.0, compact), via vår server slik MET krever:
 *  - User-Agent som identifiserer Clubkey med kontaktadresse (MET_CONTACT, f.eks. en e-postadresse til drift),
 *  - svaret caches til Expires, og vi spør med If-Modified-Since når det har gått ut.
 * Gir bare de neste timene (ForecastPayload); appen plukker timen som gjelder nå.
 * Brukes av webappen. Capacitor-appen kaller den samme adressen på serveren (NEXT_PUBLIC_API_BASE).
 */
const MET_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
const USER_AGENT = `Clubkey/0.1 ${process.env.MET_CONTACT ?? "https://clubkey.no"}`;
const KEEP_STEPS = 6;

type Entry = { payload: ForecastPayload; lastModified: string | null };
const cache = new Map<string, Entry>();

export async function GET(request: NextRequest) {
  const lat = Number(request.nextUrl.searchParams.get("lat"));
  const lon = Number(request.nextUrl.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return Response.json({ error: "lat og lon mangler" }, { status: 400 });
  }
  const key = `${roundCoord(lat)},${roundCoord(lon)}`;
  const cached = cache.get(key);
  if (cached && Date.now() < cached.payload.expires) return reply(cached.payload);

  try {
    const res = await fetch(`${MET_URL}?lat=${roundCoord(lat)}&lon=${roundCoord(lon)}`, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        ...(cached?.lastModified ? { "If-Modified-Since": cached.lastModified } : {}),
      },
      cache: "no-store",
    });
    const expires = Date.parse(res.headers.get("expires") ?? "") || Date.now() + 30 * 60_000;

    if (res.status === 304 && cached) {
      cached.payload = { ...cached.payload, expires };
      return reply(cached.payload);
    }
    if (!res.ok) throw new Error(`MET svarte ${res.status}`);

    const body = (await res.json()) as { properties?: { timeseries?: MetTimestep[] } };
    const payload: ForecastPayload = { expires, timeseries: (body.properties?.timeseries ?? []).slice(0, KEEP_STEPS) };
    cache.set(key, { payload, lastModified: res.headers.get("last-modified") });
    return reply(payload);
  } catch {
    // Ingen gamle tall uten å si det: appen skjuler værlinja når den ikke får svar.
    return Response.json({ error: "Været er ikke tilgjengelig" }, { status: 503 });
  }
}

function reply(payload: ForecastPayload) {
  const maxAge = Math.max(0, Math.floor((payload.expires - Date.now()) / 1000));
  // Åpent for alle opphav: mobilappen (Capacitor) har et annet opphav, og dette er bare offentlige værdata.
  return Response.json(payload, { headers: { "Cache-Control": `public, max-age=${maxAge}, s-maxage=${maxAge}`, "Access-Control-Allow-Origin": "*" } });
}
