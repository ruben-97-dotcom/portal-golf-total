"use client";
import Link from "next/link";
import { enabledModules } from "@/lib/domain/clubs";
import type { ModuleId } from "@/lib/domain/types";
import { useT } from "@/lib/i18n/useT";
import { IconExternal } from "@/components/ui/icons";
import { useClub } from "./ClubContext";
import { MODULE_ICON, moduleHref } from "./moduleLinks";

/** Store knapper til modulene klubben har slått på. Store trykkflater – fungerer med hansker. */
export function ModuleGrid({ only }: { only?: ModuleId[] }) {
  const club = useClub();
  const t = useT();
  const modules = enabledModules(club).filter((m) => !only || only.includes(m));

  return (
    <ul className="grid grid-cols-2 gap-3">
      {modules.map((m) => {
        const { href, external } = moduleHref(club, m);
        const Icon = MODULE_ICON[m];
        const body = (
          <>
            <span className="flex items-start justify-between">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-club-soft text-club-ink">
                <Icon size={24} />
              </span>
              {external && <IconExternal size={18} className="text-ink-3" />}
            </span>
            <span className="mt-4 block text-[17px] leading-tight font-bold tight text-ink">{t.modules[m].title}</span>
            <span className="mt-0.5 block text-sm text-ink-2">{t.modules[m].sub}</span>
          </>
        );
        const cls =
          "block min-h-[128px] rounded-3xl bg-surface p-4 shadow-card transition active:scale-[0.98] active:bg-surface-2";
        return (
          <li key={m}>
            {external ? (
              <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
                {body}
              </a>
            ) : (
              <Link href={href} className={cls}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
