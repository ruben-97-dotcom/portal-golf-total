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
 * Hjem · Book · SafeGolf · Butikk · Meg. Fast nederst, over hjemstreken. SafeGolf står i midten som en hevet,
 * rund knapp i SafeGolf sitt eget uttrykk – bare for SafeGolf-klubber (de andre har fire faner eller færre).
 */
export function BottomNav() {
  const club = useClub();
  const t = useT();
  const pathname = usePathname();
  const root = `/${club.slug}`;

  return (
    <nav aria-label={t.nav.label} className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="mx-auto flex max-w-xl">
        {navTabsInBar(club).map((tab) => {
          const href = root + PATH[tab];
          const active = tab === "home" ? pathname === root : pathname.startsWith(href);

          if (tab === "safegolf") {
            return (
              <li key={tab} className="flex flex-1 justify-center">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className="-mt-[22px] flex flex-col items-center gap-0.5 font-sora text-[12px] font-bold text-ink"
                >
                  <span
                    className={`grid h-16 w-16 place-items-center rounded-full border-4 border-surface bg-sg-green shadow-sg transition active:scale-95 ${
                      active ? "outline-2 outline-offset-1 outline-sg-signal" : ""
                    }`}
                  >
                    <SafeGolfLight height={30} />
                  </span>
                  {t.nav.safegolf}
                </Link>
              </li>
            );
          }

          const Icon = ICON[tab];
          return (
            <li key={tab} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[12px] transition-colors ${active ? "font-bold text-navy-ink" : "font-semibold text-ink-2"}`}
              >
                <Icon size={24} />
                {t.nav[tab]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
