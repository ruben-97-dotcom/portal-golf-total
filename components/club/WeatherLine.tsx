"use client";
import type { ComponentType } from "react";
import { IconCloud, IconDrop, IconPartlyCloudy, IconRain, IconSnow, IconSun, IconWind } from "@/components/ui/icons";
import { formatPrecipitation, yrUrl, type WeatherSymbol } from "@/lib/domain/weather";
import { useWeather } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

const SYMBOL: Record<WeatherSymbol, ComponentType<{ size?: number }>> = {
  sun: IconSun,
  partly: IconPartlyCloudy,
  cloud: IconCloud,
  rain: IconRain,
  snow: IconSnow,
};

/**
 * Været nå fra Yr (MET Norway) på klubbens koordinater: temperatur, vind og nedbør, og «Yr» som lenke til stedet.
 * Kan været ikke hentes, eller tallene er for gamle, skjules hele linja. Mens det hentes, holdes plassen.
 */
export function WeatherLine() {
  const club = useClub();
  const t = useT();
  const w = useWeather(club.location);
  if (w === null) return null;

  return (
    <div className="mt-2.5 border-t pt-2.5" style={{ borderColor: "var(--ck-photo-rule)" }}>
      {w === undefined ? (
        <div className="h-[22px]" aria-busy />
      ) : (
        <div className="flex h-[22px] items-center gap-2 text-[15px] font-semibold text-on-photo tabular" aria-label={t.weather.label}>
          {(() => {
            const Icon = SYMBOL[w.symbol];
            const precip = formatPrecipitation(w.precipitationMm);
            return (
              <>
                <span className="flex items-center gap-1.5">
                  <Icon size={20} />
                  <span className="sr-only">{t.weather.symbols[w.symbol]}</span>
                  {fmt(t.weather.temperature, { n: w.temperature })}
                </span>
                <Dot />
                <span className="flex items-center gap-1.5">
                  <IconWind size={18} />
                  {fmt(t.weather.wind, { n: w.windSpeed, dir: w.windFrom })}
                </span>
                <Dot />
                <span className="flex items-center gap-1.5">
                  <IconDrop size={16} />
                  {precip ?? t.weather.dry}
                </span>
              </>
            );
          })()}
          <a
            href={yrUrl(club.location)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t.weather.yrLabel}
            className="-my-3 ml-auto inline-flex h-11 items-center pl-3 text-[11px] font-medium opacity-80"
          >
            {t.weather.yr}
          </a>
        </div>
      )}
    </div>
  );
}

function Dot() {
  return (
    <span aria-hidden className="text-on-photo-muted opacity-60">
      ·
    </span>
  );
}
