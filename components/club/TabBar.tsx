"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, SVGProps } from "react";
import { SafeGolfLight } from "@/components/brand/SafeGolfLight";
import { IconBag, IconCalendar, IconHome, IconUser } from "@/components/ui/icons";
import { navTabsInBar, type NavTab } from "@/lib/domain/clubs";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

const ICON: Record<Exclude<NavTab, "safegolf">, ComponentType<SVGProps<SVGSVGElement> & { size?: number }>> = {
  home: IconHome,
  book: IconCalendar,
  shop: IconBag,
  me: IconUser,
};
const PATH: Record<NavTab, string> = { home: "", book: "/book", shop: "/butikk", safegolf: "/safegolf", me: "/meg" };

/**
 * Bunnmenyen: fast nederst, hvit, med tynn kant øverst. 52 px + hjemlinja. Hjem · Book · SafeGolf · Kafé · Meg.
 * Aktiv fane mørk og tykkere strek, de andre dempet. SafeGolf står i midten som en hevet, rund knapp i SafeGolf sitt
 * eget uttrykk – bare for SafeGolf-klubber (de andre har fire faner og ingen hevet knapp).
 */
export function TabBar() {
  const club = useClub();
  const t = useT();
  const pathname = usePathname();
  const root = `/${club.slug}`;
  const tabs = navTabsInBar(club);

  return (
    <nav
      aria-label={t.nav.label}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-nav-line bg-surface"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid h-[52px] max-w-xl" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((tab) => {
          const href = root + PATH[tab];
          const active = tab === "home" ? pathname === root : pathname.startsWith(href);
          const tone = active ? "font-bold text-ink" : "font-semibold text-nav-muted";

          if (tab === "safegolf") {
            return (
              <li key={tab} className="relative">
                <Link
                  href={href}
                  aria-label={t.nav.safegolf}
                  aria-current={active ? "page" : undefined}
                  className="flex h-full flex-col items-center justify-end pb-[5px]"
                >
                  <span className="absolute -top-[34px] left-1/2 grid h-16 w-16 -translate-x-1/2 place-items-center rounded-full border-4 border-surface bg-sg-green shadow-sg-button transition active:scale-95">
                    <SafeGolfLight height={30} />
                  </span>
                  <span className="font-sora text-[11px] leading-none font-bold text-sg-green dark:text-sg-signal">{t.nav.safegolf}</span>
                </Link>
              </li>
            );
          }

          const Icon = ICON[tab];
          return (
            <li key={tab}>
              <Link
                href={href}
                aria-label={t.nav[tab]}
                aria-current={active ? "page" : undefined}
                className={`flex h-full flex-col items-center justify-center gap-1 text-[11px] leading-none transition-colors ${tone}`}
              >
                <Icon size={24} strokeWidth={active ? 2.2 : 1.9} />
                {t.nav[tab]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
