"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { SafeGolfLight } from "@/components/brand/SafeGolfLight";
import { IconBag, IconCalendar, IconHome, IconUser } from "@/components/ui/icons";
import { navTabsInBar, type NavTab } from "@/lib/domain/clubs";
import { useT } from "@/lib/i18n/useT";
import { useClub } from "./ClubContext";

const ICON: Record<Exclude<NavTab, "safegolf">, ComponentType<{ size?: number }>> = {
  home: IconHome,
  book: IconCalendar,
  shop: IconBag,
  me: IconUser,
};
const PATH: Record<NavTab, string> = { home: "", book: "/book", shop: "/butikk", safegolf: "/safegolf", me: "/meg" };

/**
 * Bunnmenyen: en flytende pille (16 px fra sidene, 22 px fra bunnen, 68 px høy) med bare ikoner.
 * Hjem · Book · SafeGolf · Butikk · Meg. Aktiv fane i oransje. SafeGolf står i midten som en hevet, rund knapp
 * i SafeGolf sitt eget uttrykk – bare for SafeGolf-klubber (de andre har fire faner eller færre).
 */
export function FloatingNav() {
  const club = useClub();
  const t = useT();
  const pathname = usePathname();
  const root = `/${club.slug}`;

  return (
    <nav
      aria-label={t.nav.label}
      className="fixed inset-x-4 z-30 mx-auto max-w-xl"
      style={{ bottom: "calc(22px + env(safe-area-inset-bottom))" }}
    >
      <ul className="flex h-[68px] items-center rounded-[34px] border border-line bg-nav px-2 shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
        {navTabsInBar(club).map((tab) => {
          const href = root + PATH[tab];
          const active = tab === "home" ? pathname === root : pathname.startsWith(href);

          if (tab === "safegolf") {
            return (
              <li key={tab} className="flex flex-1 justify-center">
                <Link
                  href={href}
                  aria-label={t.nav.safegolf}
                  aria-current={active ? "page" : undefined}
                  className="-mt-7 grid h-[62px] w-[62px] place-items-center rounded-full border-[3px] border-sg-signal bg-sg-green transition active:scale-95"
                >
                  <SafeGolfLight height={30} />
                </Link>
              </li>
            );
          }

          const Icon = ICON[tab];
          return (
            <li key={tab} className="flex flex-1 justify-center">
              <Link
                href={href}
                aria-label={t.nav[tab]}
                aria-current={active ? "page" : undefined}
                className={`grid h-12 w-12 place-items-center rounded-full transition-colors ${active ? "text-accent" : "text-ink-2"}`}
              >
                <Icon size={24} />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
