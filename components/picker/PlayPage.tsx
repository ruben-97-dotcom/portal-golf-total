"use client";
import { useState } from "react";
import { ClubLogo } from "@/components/club/ClubLogo";
import { MODULE_ICON, moduleHref } from "@/components/club/moduleLinks";
import { ActionLink } from "@/components/ui/ActionLink";
import { IconChevronRight } from "@/components/ui/icons";
import { byDistance, clubsWith, PLAY_MODULES } from "@/lib/domain/clubs";
import type { ModuleId } from "@/lib/domain/types";
import { usePosition } from "@/lib/hooks/usePosition";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { FilterPill, FilterRow, HomeShell, LocateButton } from "./HomeShell";

/** Velg hva du vil gjøre, så hvor. Viser klubbene som har det, nærmest først, og går rett til bookingen der. */
export function PlayPage() {
  const t = useT();
  const s = t.front.play;
  const clubs = getServices().clubs.list();
  const { position } = usePosition();
  const kinds = PLAY_MODULES.filter((m) => clubsWith(clubs, m).length > 0);
  const [kind, setKind] = useState<ModuleId>(kinds[0] ?? "simulator");
  return (
    <HomeShell title={s.title} lead={s.lead}>
      <FilterRow label={s.what}>
        {kinds.map((m) => {
          const Icon = MODULE_ICON[m];
          return <FilterPill key={m} on={m === kind} onClick={() => setKind(m)}><Icon size={18} />{t.modules[m].title}</FilterPill>;
        })}
      </FilterRow>
      <LocateButton />
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {byDistance(clubsWith(clubs, kind), position).map(({ club: c, meters }) => {
          const { href, external } = moduleHref(c, kind);
          return (
            <li key={c.slug}>
              <ActionLink href={href} external={external} className="glass flex min-h-[76px] items-center gap-3.5 rounded-[22px] p-2.5 pr-4 active:opacity-80">
                <ClubLogo club={c} size={56} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <b className="truncate text-[17px] font-semibold">{c.name}</b>
                  <span className="truncate text-[13px] text-muted">{[c.address.city, meters !== null && !c.test && fmt(t.front.km, { km: Math.round(meters / 1000) }), t.modules[kind].sub].filter(Boolean).join(" · ")}</span>
                </span>
                <IconChevronRight size={18} className="flex-none text-white/50" />
              </ActionLink>
            </li>
          );
        })}
      </ul>
    </HomeShell>
  );
}
