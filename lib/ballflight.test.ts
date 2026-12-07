import { describe, expect, it } from "vitest";
import { ballFlight, DEFAULT_DRIVER_M } from "./ballflight";

describe("ballFlight", () => {
  it("gir driverlengden ved havnivå, 20 °C og vindstille", () => {
    expect(ballFlight({ driverM: 200, temperatureC: 20, altitudeM: 0, windMs: 0 })).toEqual({ today: 200, headwind: 200, tailwind: 200 });
  });
  it("trekker fra 0,36 m per grad under 20 °C på 200 m", () => {
    expect(ballFlight({ driverM: 200, temperatureC: 10, altitudeM: 0, windMs: 0 }).today).toBe(196);
    expect(ballFlight({ driverM: 200, temperatureC: 30, altitudeM: 0, windMs: 0 }).today).toBe(204);
  });
  it("legger til 1,2 % per 305 moh", () => {
    expect(ballFlight({ driverM: 200, temperatureC: 20, altitudeM: 305, windMs: 0 }).today).toBe(202);
    expect(ballFlight({ driverM: 200, temperatureC: 20, altitudeM: 1525, windMs: 0 }).today).toBe(212);
  });
  it("gir designets tall: 14°, 4 m/s og 20 moh → 198, motvind 185, medvind 207", () => {
    expect(ballFlight({ driverM: DEFAULT_DRIVER_M, temperatureC: 14, altitudeM: 20, windMs: 4 })).toEqual({ today: 198, headwind: 185, tailwind: 207 });
  });
  it("tåler negativ høyde og vind uten å gi rare tall", () => {
    expect(ballFlight({ driverM: 200, temperatureC: 20, altitudeM: -5, windMs: -3 })).toEqual({ today: 200, headwind: 200, tailwind: 200 });
  });
});
