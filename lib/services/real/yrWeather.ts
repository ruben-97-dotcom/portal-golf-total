/**
 * Ekte vær: henter fra vår egen /api/vaer (som går videre til MET Norway med riktig User-Agent og cache).
 * Holder ett svar per sted i minnet til det går ut (Expires), og viser aldri tall som er for gamle.
 */
import { currentWeather, roundCoord, type ForecastPayload, type Weather } from "@/lib/domain/weather";
import type { EpochMs, LatLng } from "@/lib/domain/types";
import type { Clock, Unsubscribe, WeatherService } from "../types";

type Entry = { payload: ForecastPayload | null; weather: Weather | null; fetching: boolean; retryAt: EpochMs };
const RETRY_MS = 5 * 60_000;

export class YrWeatherService implements WeatherService {
  private entries = new Map<string, Entry>();
  private listeners = new Set<() => void>();

  constructor(
    private clock: Clock,
    private base = "",
    private fetchImpl: typeof fetch = (...a) => fetch(...a),
  ) {}

  snapshot(location: LatLng): Weather | null | undefined {
    const key = `${roundCoord(location.lat)},${roundCoord(location.lng)}`;
    const now = this.clock.now();
    let e = this.entries.get(key);
    if (!e) {
      e = { payload: null, weather: null, fetching: false, retryAt: 0 };
      this.entries.set(key, e);
    }
    const expired = !e.payload || now >= e.payload.expires;
    if (expired && !e.fetching && now >= e.retryAt) void this.load(key, location, e);
    if (!e.payload) return e.fetching ? undefined : null;
    // Samme objekt så lenge tallene gjelder (stabil referanse for useSyncExternalStore).
    if (e.weather && now - e.weather.time > 90 * 60_000) e.weather = currentWeather(e.payload, now);
    return e.weather;
  }

  subscribe(cb: () => void): Unsubscribe {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private async load(key: string, p: LatLng, e: Entry) {
    e.fetching = true;
    try {
      const res = await this.fetchImpl(`${this.base}/api/vaer?lat=${roundCoord(p.lat)}&lon=${roundCoord(p.lng)}`);
      if (!res.ok) throw new Error(String(res.status));
      const payload = (await res.json()) as ForecastPayload;
      e.payload = payload;
      e.weather = currentWeather(payload, this.clock.now());
    } catch {
      // Ingen gamle tall uten å si det: uten svar skjules værlinja, og vi prøver igjen om litt.
      e.payload = null;
      e.weather = null;
      e.retryAt = this.clock.now() + RETRY_MS;
    } finally {
      e.fetching = false;
      this.entries.set(key, e);
      for (const l of this.listeners) l();
    }
  }
}
