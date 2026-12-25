import type { Weather, WeatherSymbol, WindDirection } from "../weather";

/** Forholdene i banespillet: været akkurat nå, eller det spilleren har valgt selv. */
export interface Conditions {
  symbol: WeatherSymbol;
  /** Meter per sekund, ti meter over bakken. */
  wind: number;
  /** Retningen vinden kommer fra, i grader (0 er nord). */
  windFrom: number;
  temperature: number;
}

export const WIND_FROM_DEG: Record<WindDirection, number> = { N: 0, NØ: 45, Ø: 90, SØ: 135, S: 180, SV: 225, V: 270, NV: 315 };
export const WIND_DIRECTIONS = Object.keys(WIND_FROM_DEG) as WindDirection[];
export const WEATHER_SYMBOLS: WeatherSymbol[] = ["sun", "partly", "cloud", "rain", "snow"];
export const CONDITION_LIMITS = { wind: [0, 20], temperature: [-10, 30] } as const;

/** Når været nå ikke kan hentes. */
export const CALM: Conditions = { symbol: "partly", wind: 3, windFrom: 225, temperature: 15 };

export const conditionsNow = (w: Weather): Conditions => ({ symbol: w.symbol, wind: w.windSpeed, windFrom: WIND_FROM_DEG[w.windFrom], temperature: w.temperature });

/** Snø krever kulde, og regn krever at det ikke fryser: velger man det ene, følger temperaturen med. */
export function withSymbol(c: Conditions, symbol: WeatherSymbol): Conditions {
  const temperature = symbol === "snow" ? Math.min(c.temperature, 0) : symbol === "rain" ? Math.max(c.temperature, 2) : c.temperature;
  return { ...c, symbol, temperature };
}
export function withTemperature(c: Conditions, temperature: number): Conditions {
  const symbol = c.symbol === "snow" && temperature > 1 ? "rain" : c.symbol === "rain" && temperature < 1 ? "snow" : c.symbol;
  return { ...c, temperature, symbol };
}

/** Er det vått, triller ballen kortere. */
export const isWet = (c: Conditions): boolean => c.symbol === "rain" || c.symbol === "snow";

/** Vinden sett fra slaget: hvor mye den hjelper (minus er motvind) og skyver mot høyre, i m/s. */
export function windFor(c: Conditions, dir: number): { tail: number; right: number } {
  const to = ((c.windFrom + 180) * Math.PI) / 180 - dir;
  return { tail: Math.cos(to) * c.wind, right: Math.sin(to) * c.wind };
}
