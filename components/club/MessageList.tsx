"use client";
import { formatWhen } from "@/lib/format";
import { useClubMessages } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";

/** Siste meldinger fra klubben. */
export function MessageList() {
  const club = useClub();
  const t = useT();
  const messages = useClubMessages(club.slug);
  if (!messages) return <div className="glass h-24 animate-pulse rounded-[22px]" aria-busy />;
  if (messages.length === 0) return <p className="px-1 text-[14px] text-muted">{t.club.noMessages}</p>;
  const now = getServices().clock.now();

  return (
    <ul className="glass divide-y divide-white/10 overflow-hidden rounded-[22px]" aria-label={t.club.messages}>
      {messages.map((m) => (
        <li key={m.id} className="p-4">
          <p className="text-xs text-muted tabular">{formatWhen(m.createdAt, now, t.common)}</p>
          <h3 className="mt-1 text-[16px] font-semibold">{m.title}</h3>
          <p className="mt-1 text-[14px] text-muted">{m.body}</p>
        </li>
      ))}
    </ul>
  );
}
