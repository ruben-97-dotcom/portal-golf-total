/**
 * DEMODATA: fast vær for den frittstående demofilen, som ikke har noen server å hente fra Yr gjennom.
 * Webappen henter ekte vær fra Yr også i demomodus (lib/services/real/yrWeather.ts).
 */
import type { Weather } from "@/lib/domain/weather";
import type { WeatherService } from "../types";

const DEMO_WEATHER: Weather = { time: 0, temperature: 14, windSpeed: 4, windFrom: "SV", precipitationMm: 0, symbol: "partly" };

export class MockWeatherService implements WeatherService {
  snapshot(): Weather {
    return DEMO_WEATHER;
  }
  subscribe() {
    return () => {};
  }
}
