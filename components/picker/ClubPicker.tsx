"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { BackButton } from "@/components/ui/BackButton";
import { ClubLogo } from "@/components/club/ClubLogo";
import { PillButton } from "@/components/ui/PillButton";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { IconChevronRight, IconLocate, IconSearch } from "@/components/ui/icons";
import { nearestClub, NEAREST_AUTO_OPEN_METERS, searchClubs } from "@/lib/domain/clubs";
import { useSelectedClub } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";

/**
 * Forsiden: velg klubb – nærmeste med posisjon, eller søk (som i SafeGolf-appen).
 * Valgt klubb huskes: neste gang åpner appen rett på klubben. «Bytt klubb» kommer hit med ?velg=1.
 */
export function ClubPicker() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const services = getServices();
  const clubs = services.clubs.list();
  const remembered = useSelectedClub();
  const choosing = params.get("velg") === "1";

  const [query, setQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    if (!choosing && remembered && services.clubs.get(remembered)) router.replace(`/${remembered}`);
  }, [choosing, remembered, router, services.clubs]);

  const hits = useMemo(() => searchClubs([...clubs], query), [clubs, query]);

  function findNearest() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setNote({ text: t.picker.noGeo, error: true });
      return;
    }
    setLocating(true);
    setNote({ text: t.picker.locating, error: false });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        const best = nearestClub([...clubs], { lat: p.coords.latitude, lng: p.coords.longitude });
        if (!best) return;
        if (best.meters > NEAREST_AUTO_OPEN_METERS) {
          setNote({ text: fmt(t.picker.farAway, { name: best.club.name, km: Math.round(best.meters / 1000) }), error: false });
          return;
        }
        router.push(`/${best.club.slug}`);
      },
      () => {
        setLocating(false);
        setNote({ text: t.picker.geoFailed, error: true });
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 60_000 },
    );
  }

  // Unngå at lista blinker forbi før vi sender brukeren til klubben de valgte sist.
  if (remembered === undefined || (!choosing && remembered && services.clubs.get(remembered))) {
    return <div className="min-h-dvh bg-canvas" aria-busy />;
  }

  return (
    <main className="mx-auto min-h-dvh max-w-xl bg-surface px-5 pb-12 text-ink" style={{ paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* Kom man hit med «Bytt klubb», kan man gå tilbake til klubben man var i. */}
          {choosing && remembered && services.clubs.get(remembered) && <BackButton href={`/${remembered}`} />}
          <ClubkeyLogo variant="negativ" height={28} />
        </div>
        <DemoBadge />
      </div>

      <h1 className="mt-12 text-[40px] leading-[1.02] font-extrabold tight">{t.picker.title}</h1>
      <p className="mt-3 text-lg text-ink-2">{t.picker.intro}</p>

      <PillButton onClick={findNearest} disabled={locating} className="mt-8 w-full">
        <IconLocate size={22} />
        {locating ? t.picker.locating : t.picker.nearest}
      </PillButton>

      <label className="mt-3 flex h-14 items-center gap-3 rounded-full bg-soft px-5 focus-within:outline-2 focus-within:outline-accent">
        <IconSearch size={22} className="text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.picker.search}
          aria-label={t.picker.search}
          className="h-full flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted"
        />
      </label>

      <p className={`mt-3 min-h-6 text-[15px] ${note?.error ? "text-stop" : "text-ink-2"}`} aria-live="polite">
        {note?.text ?? ""}
      </p>

      <h2 className="label mt-6 mb-3">{t.picker.clubs}</h2>
      {hits.length === 0 ? (
        <p className="text-ink-2">{t.picker.none}</p>
      ) : (
        <ul className="space-y-3">
          {hits.map((c) => (
            <li key={c.slug}>
              <Link href={`/${c.slug}`} className="flex min-h-[84px] items-center gap-4 rounded-[18px] bg-soft p-3 pr-4 active:opacity-80">
                <ClubLogo club={c} size={60} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-extrabold tight">{c.name}</span>
                  <span className="block text-sm text-ink-2">
                    {c.address.city} · {fmt(t.picker.holes, { n: c.facts.holes })}
                    {remembered === c.slug && <> · {t.picker.remembered}</>}
                  </span>
                </span>
                <IconChevronRight size={20} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
