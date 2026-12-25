"use client";
import { useMemo } from "react";
import { Segmented } from "@/components/club/BookingParts";
import { CONDITION_LIMITS, WEATHER_SYMBOLS, WIND_DIRECTIONS, WIND_FROM_DEG, withSymbol, withTemperature, type Conditions } from "@/lib/domain/course/conditions";
import { flatDistance, type GameClub } from "@/lib/domain/course/shot";
import type { Weather } from "@/lib/domain/weather";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { Sheet, SKY_ICON, Slider } from "./parts";

/** Været i spillet: som det er akkurat nå (Yr), eller slik spilleren vil ha det. Slagene følger med. */
export function WeatherSheet({ now, value, own, clubs, onChange, onClose }: { now: Weather | null | undefined; value: Conditions; own: boolean; clubs: readonly GameClub[]; onChange: (c: Conditions | null) => void; onClose: () => void }) {
  const t = useT();
  const s = t.game;
  const iron = clubs.find((c) => c.id === "7i")!;
  const effect = useMemo(() => {
    const go = (wind: number, windFrom: number) => Math.round(flatDistance(iron, { ...value, wind, windFrom }));
    return { a: go(value.wind, 0), b: go(value.wind, 180), c: go(0, 0) };
  }, [iron, value]);
  return (
    <Sheet title={s.weather} onClose={onClose}>
      <Segmented label={s.weather} options={[{ title: s.weatherNow, sub: s.weatherNowSub }, { title: s.weatherOwn, sub: s.weatherOwnSub }]} value={own ? 1 : 0} onChange={(i) => onChange(i === 0 ? null : value)} />
      {!own && now === undefined && <p className="m-0 text-[14px] text-muted">{s.weatherWait}</p>}
      {!own && now === null && <p className="m-0 text-[14px] text-muted">{s.weatherMissing}</p>}
      <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label={s.sky}>
        {WEATHER_SYMBOLS.map((k) => {
          const Icon = SKY_ICON[k];
          const on = value.symbol === k;
          return (
            <button key={k} type="button" role="radio" aria-checked={on} onClick={() => onChange(withSymbol(value, k))} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-[16px] ${on ? "bg-white text-on-white" : "bg-glass"}`}>
              <Icon size={24} />
              <span className="text-[11px] font-semibold">{t.weather.short[k]}</span>
            </button>
          );
        })}
      </div>
      <Slider label={s.windSpeed} text={fmt(s.ms, { n: value.wind })} value={value.wind} min={CONDITION_LIMITS.wind[0]} max={CONDITION_LIMITS.wind[1]} step={1} onChange={(wind) => onChange({ ...value, wind })} />
      <div>
        <p className="m-0 mb-1.5 text-[13px] text-muted">{s.windFrom}</p>
        <div className="grid grid-cols-8 gap-1.5" role="radiogroup" aria-label={s.windFrom}>
          {WIND_DIRECTIONS.map((d) => {
            const on = WIND_FROM_DEG[d] === value.windFrom;
            return (
              <button key={d} type="button" role="radio" aria-checked={on} onClick={() => onChange({ ...value, windFrom: WIND_FROM_DEG[d] })} className={`min-h-11 rounded-[12px] text-[14px] font-semibold ${on ? "bg-white text-on-white" : "bg-glass"}`}>
                {d}
              </button>
            );
          })}
        </div>
      </div>
      <Slider label={s.temperature} text={fmt(s.degrees, { n: value.temperature })} value={value.temperature} min={CONDITION_LIMITS.temperature[0]} max={CONDITION_LIMITS.temperature[1]} step={1} onChange={(v) => onChange(withTemperature(value, v))} />
      <p className="m-0 text-[14px] text-muted">{fmt(s.effect, effect)}</p>
    </Sheet>
  );
}
