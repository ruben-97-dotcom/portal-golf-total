/**
 * «Driveren i dag»: hvor langt driveren går med dagens vær og klubbens høyde over havet.
 *
 * TOMMELFINGERREGLER, IKKE FASIT. Tallene er grove anslag fra vanlige golfregler, ment som et hint på forsiden:
 *  - Utgangspunkt: medlemmets driverlengde (standard 200 m) ved havnivå og 20 °C.
 *  - Temperatur: lengde × 0,0018 × (T − 20), cirka 0,36 m per grad på 200 m.
 *  - Høyde: lengde × 0,012 × (moh ÷ 305), cirka 1,2 % per 1000 fot.
 *  - Luftfuktighet: regnes som 0 (nesten ingen effekt).
 *  - Vind (1 m/s ≈ 2,237 mph): motvind −0,75 % per mph, medvind +0,5 % per mph, regnet fra «i dag».
 * Alt avrundes til hele meter.
 */

export const DEFAULT_DRIVER_M = 200;
export const MPH_PER_MS = 2.237;

export interface BallFlight {
  /** Med dagens temperatur og høyde, uten vind. */
  today: number;
  /** Rett mot vinden. */
  headwind: number;
  /** Med vinden i ryggen. */
  tailwind: number;
}

export function ballFlight(input: { driverM: number; temperatureC: number; altitudeM: number; windMs: number }): BallFlight {
  const { driverM, temperatureC, altitudeM, windMs } = input;
  const temperature = driverM * 0.0018 * (temperatureC - 20);
  const altitude = driverM * 0.012 * (Math.max(0, altitudeM) / 305);
  const today = driverM + temperature + altitude;
  const mph = Math.max(0, windMs) * MPH_PER_MS;
  return {
    today: Math.round(today),
    headwind: Math.round(today * (1 - 0.0075 * mph)),
    tailwind: Math.round(today * (1 + 0.005 * mph)),
  };
}
