"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { BackButton } from "@/components/ui/BackButton";
import { DemoBadge } from "@/components/ui/DemoBadge";
import { IconCalendar, IconCourse, IconLocate, IconTrophy, IconUser } from "@/components/ui/icons";
import { PhotoBackground } from "@/components/ui/PhotoBackground";
import { locate, usePosition } from "@/lib/hooks/usePosition";
import { useSelectedClub } from "@/lib/hooks/useServices";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";

/** Forsiden før man går inn i en klubb: Klubber · Spill · Turneringer · Meg. ?velg=1 så man ikke sendes rett til klubben sin. */
const TABS = [
  { id: "clubs", href: "/?velg=1", path: "/", icon: IconCourse },
  { id: "play", href: "/spill", path: "/spill", icon: IconCalendar },
  { id: "tournaments", href: "/turneringer", path: "/turneringer", icon: IconTrophy },
  { id: "me", href: "/meg", path: "/meg", icon: IconUser },
] as const;

export function HomeShell({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  useStatusBar("--ck-bg", "light");
  const t = useT();
  const pathname = usePathname();
  const chosen = useSelectedClub();
  const club = chosen ? getServices().clubs.get(chosen) : undefined;
  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-bg font-sans text-text" style={{ paddingBottom: "calc(112px + env(safe-area-inset-bottom))" }}>
      <PhotoBackground variant="page" image={club?.images.hero} />
      <div className="relative mx-auto max-w-xl px-4">
        <header style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
          <div className="flex h-11 items-center justify-between gap-3">
            <span className="flex items-center gap-3">
              {/* Kom man fra klubben sin, kan man gå tilbake dit. */}
              {club && <BackButton href={`/${club.slug}`} />}
              <ClubkeyLogo variant="negativ" height={22} />
            </span>
            <DemoBadge tone="onPhoto" />
          </div>
          <h1 className="mt-5 mb-0 text-[38px] leading-none font-bold headline">{title}</h1>
          <p className="mt-2 mb-5 text-[14px] text-muted">{lead}</p>
        </header>
        <main className="flex flex-col gap-3">{children}</main>
      </div>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-[4] h-[120px]" style={{ background: "var(--ck-bottom-fade)" }} />
      <nav
        aria-label={t.nav.label}
        className="fixed inset-x-[14px] z-30 mx-auto max-w-[560px] rounded-[32px] border border-tabbar-border bg-tabbar shadow-tabbar blur-bar"
        style={{ bottom: "calc(18px + env(safe-area-inset-bottom) * 0.5)" }}
      >
        <ul className="grid h-16 grid-cols-4">
          {TABS.map(({ id, href, path, icon: Icon }) => {
            const active = pathname === path;
            return (
              <li key={id}>
                <Link href={href} aria-current={active ? "page" : undefined} className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] leading-none ${active ? "font-bold text-white" : "font-semibold text-faint"}`}>
                  <Icon size={24} strokeWidth={active ? 2.2 : 1.9} />
                  {t.front.tabs[id]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

/** Et valg i en rad (filter). */
export function FilterPill({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`inline-flex min-h-11 flex-none items-center gap-2 rounded-full px-4 text-[14px] font-semibold ${on ? "bg-white text-on-white" : "glass text-white"}`}>
      {children}
    </button>
  );
}

/** Rad med filtre som kan dras til siden, helt ut til kanten. */
export function FilterRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
      {children}
    </div>
  );
}

/** «Bruk posisjonen min», til telefonen har svart. Så sorteres det etter avstand. */
export function LocateButton() {
  const t = useT();
  const { state } = usePosition();
  if (state === "on") return null;
  return (
    <>
      <button type="button" disabled={state === "locating"} onClick={() => void locate()} className="inline-flex min-h-11 items-center gap-2 self-start text-[14px] font-semibold underline-offset-4 hover:underline disabled:opacity-60">
        <IconLocate size={18} />
        {state === "locating" ? t.picker.locating : t.front.locate}
      </button>
      {(state === "failed" || state === "unavailable") && <p role="alert" className="m-0 text-[13px] text-muted">{t.front.noPosition}</p>}
    </>
  );
}
