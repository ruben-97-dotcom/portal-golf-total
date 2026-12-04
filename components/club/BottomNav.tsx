"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType } from "react";
import { navTabs, type NavTab } from "@/lib/domain/clubs";
import { useT } from "@/lib/i18n/useT";
import { IconBag, IconCalendar, IconHome, IconShield, IconUser } from "@/components/ui/icons";
import { useClub } from "./ClubContext";

const ICON: Record<NavTab, ComponentType<{ size?: number }>> = {
  home: IconHome,
  book: IconCalendar,
  shop: IconBag,
  safegolf: IconShield,
  me: IconUser,
};
const PATH: Record<NavTab, string> = { home: "", book: "/book", shop: "/butikk", safegolf: "/safegolf", me: "/meg" };

/** Hjem · Book · Butikk · (SafeGolf) · Meg. Fast nederst, over hjemstreken. */
export function BottomNav() {
  const club = useClub();
  const t = useT();
  const pathname = usePathname();
  const root = `/${club.slug}`;

  return (
    <nav
      aria-label={t.nav.label}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur-xl"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-xl">
        {navTabs(club).map((tab) => {
          const href = root + PATH[tab];
          const active = tab === "home" ? pathname === root : pathname.startsWith(href);
          const Icon = ICON[tab];
          const isSg = tab === "safegolf";
          return (
            <li key={tab} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-0.5 text-[12px] font-semibold transition-colors ${
                  active ? (isSg ? "text-[#14814b] dark:text-sg-signal" : "text-club-ink") : "text-ink-3"
                } ${isSg ? "font-sora" : ""}`}
              >
                <span className={`grid h-8 w-14 place-items-center rounded-full transition-colors ${active ? (isSg ? "bg-sg-signal/20" : "bg-club-soft") : ""}`}>
                  <Icon size={24} />
                </span>
                {t.nav[tab]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
