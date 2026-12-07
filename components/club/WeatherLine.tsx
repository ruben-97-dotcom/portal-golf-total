"use client";
import type { ComponentType } from "react";
import { IconCloud, IconDirection, IconDrop, IconRain, IconSnow, IconSunCloud, IconSunFilled } from "@/components/ui/icons";
import { ballFlight } from "@/lib/ballflight";
import { formatPrecipitation, yrUrl, type Weather, type WeatherSymbol, type WindDirection } from "@/lib/domain/weather";
import { useDriverLength, useWeather } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

const SYMBOL: Record<WeatherSymbol, ComponentType<{ size?: number }>> = {
  sun: IconSunFilled,
  partly: IconSunCloud,
  cloud: IconCloud,
  rain: IconRain,
  snow: IconSnow,
};
const FROM_DEG: Record<WindDirection, number> = { N: 0, NØ: 45, Ø: 90, SØ: 135, S: 180, SV: 225, V: 270, NV: 315 };

/**
 * Været nå fra Yr (MET Norway) på klubbens koordinater: ikon og temperatur med beskrivelse, vind med en pil som
 * peker dit vinden blåser, nedbør og «Yr» (lenke til yr.no) helt til høyre. Under: «Driveren i dag» (ballflukt).
 * Kan været ikke hentes, eller tallene er for gamle, skjules begge linjene. Mens det hentes, holdes plassen.
 */
export function WeatherLine() {
  const club = useClub();
  const t = useT();
  const w = useWeather(club.location);
  if (w === null) return null;
  if (w === undefined) return <div className="h-[43px]" aria-busy />;

  const Icon = SYMBOL[w.symbol];
  const precip = formatPrecipitation(w.precipitationMm);
  return (
    <>
      <div className="photo-text flex h-5 items-center gap-3 text-[14px] font-semibold tabular" aria-label={t.weather.label}>
        <span className="flex items-center gap-1.5">
          <Icon size={20} />
          {fmt(t.weather.temperature, { n: w.temperature })} {t.weather.short[w.symbol]}
        </span>
        <span className="flex items-center gap-1.5" aria-label={fmt(t.weather.windLabel, { n: w.windSpeed, dir: w.windFrom })}>
          {/* Pilen peker dit vinden blåser: motsatt av retningen den kommer fra. */}
          <IconDirection size={14} style={{ transform: `rotate(${FROM_DEG[w.windFrom] + 180}deg)` }} />
          <span aria-hidden>{fmt(t.weather.wind, { n: w.windSpeed, dir: w.windFrom })}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <IconDrop size={16} />
          {precip ?? t.weather.dry}
        </span>
        <a
          href={yrUrl(club.location)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t.weather.yrLabel}
          className="-my-3 ml-auto inline-flex h-11 items-center pl-2 text-[10px] font-medium opacity-65"
        >
          {t.weather.yr}
        </a>
      </div>
      <BallFlightLine weather={w} />
    </>
  );
}

/** «Driveren i dag 198 m · motvind 185 · medvind 207» – tommelfingerregler fra lib/ballflight.ts. */
function BallFlightLine({ weather }: { weather: Weather }) {
  const club = useClub();
  const t = useT();
  const driver = useDriverLength();
  if (driver === undefined) return <div className="-mt-1 h-[15px]" />;
  const f = ballFlight({ driverM: driver, temperatureC: weather.temperature, altitudeM: club.altitudeM, windMs: weather.windSpeed });
  return (
    <p className="photo-text -mt-1 flex items-baseline gap-2.5 text-[12px] font-medium opacity-[.92] tabular" title={t.ballflight.note}>
      <span className="opacity-75">{t.ballflight.label}</span>
      <b className="text-[13px] font-bold">{fmt(t.ballflight.meters, { n: f.today })}</b>
      <span className="text-headwind">{fmt(t.ballflight.headwind, { n: f.headwind })}</span>
      <span className="text-sg-signal-soft">{fmt(t.ballflight.tailwind, { n: f.tailwind })}</span>
    </p>
  );
}
