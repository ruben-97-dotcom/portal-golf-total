import { describe, expect, it, vi } from "vitest";
import type { ForecastPayload } from "@/lib/domain/weather";
import { YrWeatherService } from "./yrWeather";

const NOW = Date.parse("2026-06-01T12:20:00Z");
const payload: ForecastPayload = {
  expires: NOW + 30 * 60_000,
  timeseries: [
    {
      time: "2026-06-01T12:00:00Z",
      data: {
        instant: { details: { air_temperature: 14.2, wind_speed: 3.9, wind_from_direction: 220 } },
        next_1_hours: { summary: { symbol_code: "partlycloudy_day" }, details: { precipitation_amount: 0 } },
      },
    },
  ],
};
const flush = () => new Promise((r) => setTimeout(r, 0));
const at = { lat: 59.3722, lng: 5.2486 };

describe("YrWeatherService", () => {
  it("henter fra vår egen server og gir samme objekt til tallene går ut", async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response(JSON.stringify(payload)));
    const s = new YrWeatherService({ now: () => NOW }, "", fetchImpl as unknown as typeof fetch);
    expect(s.snapshot(at)).toBeUndefined();
    await flush();
    const w = s.snapshot(at);
    expect(w).toMatchObject({ temperature: 14, windSpeed: 4, windFrom: "SV", precipitationMm: 0, symbol: "partly" });
    expect(s.snapshot(at)).toBe(w);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("/api/vaer?lat=59.3722&lon=5.2486");
  });

  it("skjuler været når det ikke kan hentes", async () => {
    const fetchImpl = vi.fn(async () => new Response("", { status: 503 }));
    const s = new YrWeatherService({ now: () => NOW }, "", fetchImpl as unknown as typeof fetch);
    s.snapshot(at);
    await flush();
    expect(s.snapshot(at)).toBeNull();
  });
});
