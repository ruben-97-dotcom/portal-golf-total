import { describe, expect, it } from "vitest";
import { currentWeather, formatPrecipitation, windDirection, weatherSymbol, yrUrl, type ForecastPayload } from "./weather";

const step = (time: string, temp: number, extra: Partial<{ mm: number; code: string; dir: number }> = {}) => ({
  time,
  data: {
    instant: { details: { air_temperature: temp, wind_speed: 4.3, wind_from_direction: extra.dir ?? 225 } },
    next_1_hours: { summary: { symbol_code: extra.code ?? "partlycloudy_day" }, details: { precipitation_amount: extra.mm ?? 0 } },
  },
});

const payload: ForecastPayload = {
  expires: Date.parse("2026-06-01T12:30:00Z"),
  timeseries: [step("2026-06-01T11:00:00Z", 13.6), step("2026-06-01T12:00:00Z", 14.4, { mm: 0.4, code: "lightrain" }), step("2026-06-01T13:00:00Z", 15)],
};

describe("windDirection", () => {
  it("gir åtte retninger på norsk", () => {
    expect([0, 44, 90, 135, 180, 225, 270, 315, 350, -45].map(windDirection)).toEqual(["N", "NØ", "Ø", "SØ", "S", "SV", "V", "NV", "N", "NV"]);
  });
});

describe("weatherSymbol", () => {
  it("kobler MET-kodene til fem ikoner", () => {
    expect(weatherSymbol("clearsky_day")).toBe("sun");
    expect(weatherSymbol("fair_night")).toBe("partly");
    expect(weatherSymbol("partlycloudy_day")).toBe("partly");
    expect(weatherSymbol("cloudy")).toBe("cloud");
    expect(weatherSymbol("fog")).toBe("cloud");
    expect(weatherSymbol("heavyrainshowersandthunder_day")).toBe("rain");
    expect(weatherSymbol("lightsleet")).toBe("snow");
    expect(weatherSymbol(undefined)).toBe("cloud");
  });
});

describe("currentWeather", () => {
  it("bruker timen som gjelder nå, avrundet", () => {
    const w = currentWeather(payload, Date.parse("2026-06-01T12:20:00Z"));
    expect(w).toEqual({ time: Date.parse("2026-06-01T12:00:00Z"), temperature: 14, windSpeed: 4, windFrom: "SV", precipitationMm: 0.4, symbol: "rain" });
  });
  it("skjuler været når varselet er for gammelt", () => {
    expect(currentWeather(payload, Date.parse("2026-06-01T16:00:00Z"))).toBeNull();
  });
  it("skjuler været når det ikke finnes tall for nå", () => {
    expect(currentWeather(payload, Date.parse("2026-06-01T09:00:00Z"))).toBeNull();
    expect(currentWeather({ expires: 0, timeseries: [] }, 0)).toBeNull();
  });
});

describe("formatPrecipitation", () => {
  it("gir null for tørt og mm med komma ellers", () => {
    expect(formatPrecipitation(0)).toBeNull();
    expect(formatPrecipitation(0.4)).toBe("0,4 mm");
    expect(formatPrecipitation(2)).toBe("2 mm");
  });
});

describe("yrUrl", () => {
  it("lenker til stedet på yr.no med fire desimaler", () => {
    expect(yrUrl({ lat: 59.37221234, lng: 5.2486 })).toBe("https://www.yr.no/nb/v%C3%A6rvarsel/daglig-tabell/59.3722,5.2486");
  });
});
