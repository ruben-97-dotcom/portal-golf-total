"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, SVGProps } from "react";
import { SafeGolfLight } from "@/components/brand/SafeGolfLight";
import { IconBag, IconCalendar, IconHome, IconInfo, IconUser } from "@/components/ui/icons";
import { navTabsInBar, type NavTab } from "@/lib/domain/clubs";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

const ICON: Record<Exclude<NavTab, "safegolf">, ComponentType<SVGProps<SVGSVGElement> & { size?: number }>> = {
  home: IconHome,
  book: IconCalendar,
  shop: IconBag,
  me: IconUser,
  info: IconInfo,
};
const PATH: Record<NavTab, string> = { home: "", book: "/book", shop: "/butikk", safegolf: "/safegolf", me: "/meg", info: "/info" };

/** Detaljsidene har den faste linja nederst (StickyActionBar) i stedet for bunnmenyen. */
export function hidesTabBar(pathname: string, slug: string): boolean {
  const root = `/${slug}`;
  return [`${root}/baller`, `${root}/baller/hent`, `${root}/book/simulator`, `${root}/book/golfbil`, `${root}/book/protime`, `${root}/book/scooter`, `${root}/kurs`, `${root}/turnering`, `${root}/meg/bookinger/mat`, `${root}/butikk/kjop`, `${root}/butikk/pakke`, `${root}/logg-inn`, `${root}/info/spill`, `${root}/meg/baner`].includes(pathname);
}

/**
 * Den svevende bunnmenyen: en mørk glasspille 14 px fra sidene og 18 px fra bunnen, 64 px høy.
 * Hjem · Book · SafeGolf · Butikk · Meg (koblede klubber: Info, og Meg øverst til høyre). Aktiv fane hvit og 700, de andre dempet. SafeGolf i midten er en rund knapp
 * (62 px) i SafeGolf sitt grønne uttrykk, hevet 34 px over menyen – bare for SafeGolf-klubber (andre har fire faner).
 * Under menyen ligger en mørk overgang så innholdet ikke kolliderer med den.
 */
export function FloatingTabBar() {
  const club = useClub();
  const t = useT();
  const pathname = usePathname();
  const root = `/${club.slug}`;
  // SafeGolf-appen har sin egen meny nederst.
  if (hidesTabBar(pathname, club.slug) || (club.syntriq?.safegolfApp && pathname === `${root}/safegolf`)) return null;
  const tabs = navTabsInBar(club);

  return (
    <>
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-[4] h-[120px]" style={{ background: "var(--ck-bottom-fade)" }} />
      <nav data-bunnmeny
        aria-label={t.nav.label}
        className="fixed inset-x-[14px] z-30 mx-auto max-w-[560px] rounded-[32px] border border-tabbar-border bg-tabbar shadow-tabbar blur-bar"
        style={{ bottom: "calc(18px + env(safe-area-inset-bottom) * 0.5)" }}
      >
        <ul className="grid h-16" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((tab) => {
            const href = root + PATH[tab];
            const active = tab === "home" ? pathname === root : pathname.startsWith(href);

            if (tab === "safegolf") {
              return (
                <li key={tab} className="flex items-center justify-center">
                  <Link
                    href={href}
                    aria-label={t.nav.safegolf}
                    aria-current={active ? "page" : undefined}
                    className="-mt-[34px] grid h-[62px] w-[62px] place-items-center rounded-full border-4 border-white/90 bg-sg-green shadow-sg-button transition active:scale-95"
                  >
                    <SafeGolfLight height={26} />
                  </Link>
                </li>
              );
            }

            const Icon = ICON[tab];
            return (
              <li key={tab}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] leading-none ${active ? "font-bold text-white" : "font-semibold text-faint"}`}
                >
                  <Icon size={24} strokeWidth={active ? 2.2 : 1.9} />
                  {t.nav[tab]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

/** Eldre navn. */
export const TabBar = FloatingTabBar;
