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
  if (!messages) return <div className="h-24 animate-pulse rounded-[24px] bg-surface shadow-card" aria-busy />;
  if (messages.length === 0) return <p className="text-ink-2">{t.club.noMessages}</p>;
  const now = getServices().clock.now();

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-[24px] bg-surface shadow-card">
      {messages.map((m) => (
        <li key={m.id} className="p-5">
          <p className="text-xs text-ink-3 tabular">{formatWhen(m.createdAt, now, t.common)}</p>
          <h3 className="mt-1 text-[17px] font-extrabold tight">{m.title}</h3>
          <p className="mt-1 text-[15px] text-ink-2">{m.body}</p>
        </li>
      ))}
    </ul>
  );
}
