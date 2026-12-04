/**
 * Været på forsiden, fra MET Norway Locationforecast 2.0 (compact) – det samme som Yr viser.
 * Rene funksjoner: tolke svaret, vindretning og værsymbol. Hentingen ligger i tjenestene og app/api/vaer.
 */
import type { EpochMs, LatLng } from "./types";

export type WeatherSymbol = "sun" | "partly" | "cloud" | "rain" | "snow";
export type WindDirection = "N" | "NØ" | "Ø" | "SØ" | "S" | "SV" | "V" | "NV";

export interface Weather {
  /** Tidspunktet tallene gjelder for (timen i varselet). */
  time: EpochMs;
  temperature: number;
  windSpeed: number;
  windFrom: WindDirection;
  /** Nedbør neste time i mm. 0 = tørt. */
  precipitationMm: number;
  symbol: WeatherSymbol;
}

/** Det vi trenger fra MET-svaret (properties.timeseries), og når svaret går ut (Expires). */
export interface ForecastPayload {
  expires: EpochMs;
  timeseries: MetTimestep[];
}

export interface MetTimestep {
  time: string;
  data: {
    instant: { details: { air_temperature?: number; wind_speed?: number; wind_from_direction?: number } };
    next_1_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
    next_6_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
  };
}

const DIRECTIONS: WindDirection[] = ["N", "NØ", "Ø", "SØ", "S", "SV", "V", "NV"];

/** Vinden kommer fra (grader, 0 = nord) → N, NØ, Ø, SØ, S, SV, V eller NV. */
export function windDirection(degrees: number): WindDirection {
  const i = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
  return DIRECTIONS[i] ?? "N";
}

/** MET-symbolkoden («partlycloudy_day», «lightrainshowers_night» …) → et av fem enkle ikoner. */
export function weatherSymbol(code: string | undefined): WeatherSymbol {
  const c = (code ?? "").replace(/_(day|night|polartwilight)$/, "");
  if (/snow|sleet/.test(c)) return "snow";
  if (/rain|thunder/.test(c)) return "rain";
  if (c === "clearsky" || c === "fair") return c === "fair" ? "partly" : "sun";
  if (c === "partlycloudy") return "partly";
  return "cloud";
}

/** Hvor gamle tall vi viser. Er varselet eldre enn dette (eller i framtiden), skjules værlinja. */
export const MAX_WEATHER_AGE_MS = 90 * 60_000;

/**
 * Plukker timen som gjelder nå (den siste som har startet), og gir null når det ikke finnes tall for nå –
 * da skjuler appen hele værlinja i stedet for å vise gamle tall.
 */
export function currentWeather(payload: ForecastPayload, now: EpochMs): Weather | null {
  let pick: MetTimestep | null = null;
  for (const step of payload.timeseries) {
    const t = Date.parse(step.time);
    if (Number.isNaN(t) || t > now + 30 * 60_000) break;
    pick = step;
  }
  if (!pick) return null;
  const time = Date.parse(pick.time);
  if (now - time > MAX_WEATHER_AGE_MS) return null;

  const d = pick.data.instant.details;
  if (d.air_temperature === undefined || d.wind_speed === undefined || d.wind_from_direction === undefined) return null;
  const next = pick.data.next_1_hours ?? pick.data.next_6_hours;
  return {
    time,
    temperature: Math.round(d.air_temperature) || 0,
    windSpeed: Math.round(d.wind_speed),
    windFrom: windDirection(d.wind_from_direction),
    precipitationMm: next?.details?.precipitation_amount ?? 0,
    symbol: weatherSymbol(next?.summary?.symbol_code),
  };
}

/** Nedbør som tekst-del: null betyr «Tørt», ellers «0,4 mm». */
export function formatPrecipitation(mm: number): string | null {
  if (mm <= 0) return null;
  return `${mm.toLocaleString("nb-NO", { maximumFractionDigits: 1 })} mm`;
}

/** MET vil ha høyst fire desimaler i koordinatene (bedre cache hos dem og oss). */
export function roundCoord(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

/** Stedets side på yr.no, ut fra koordinatene. */
export function yrUrl(p: LatLng): string {
  return `https://www.yr.no/nb/v%C3%A6rvarsel/daglig-tabell/${roundCoord(p.lat)},${roundCoord(p.lng)}`;
}
