"use client";
import { GlassCard } from "@/components/ui/GlassCard";
import { formatHoleList, summarizeCourse, type CourseFlag } from "@/lib/domain/courseStatus";
import type { CourseLevel } from "@/lib/domain/types";
import { formatWhen } from "@/lib/format";
import { useCourseConditions } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { useClub } from "./ClubContext";

const LEVEL: Record<CourseLevel, { dot: string; soft: string; text: string }> = {
  open: { dot: "bg-go", soft: "bg-go-soft", text: "text-go" },
  restricted: { dot: "bg-caution", soft: "bg-caution-soft", text: "text-caution" },
  closed: { dot: "bg-stop", soft: "bg-stop-soft", text: "text-stop" },
};

/** Dagens banestatus i detalj (Meg → Klubben). Farge betyr status (samme farger som golfbilskjermen). */
export function CourseStatusCard() {
  const club = useClub();
  const t = useT();
  const c = useCourseConditions(club.slug);

  if (!c) return <div className="glass h-[132px] animate-pulse rounded-[22px]" aria-busy />;

  const s = summarizeCourse(c);
  const style = LEVEL[s.level];
  const flagText = (f: CourseFlag) =>
    f === "work" ? fmt(t.course.work, { holes: formatHoleList(s.workOnHoles, t.common.and) }) : t.course[f];

  return (
    <GlassCard as="section" aria-labelledby="banestatus" className="p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 id="banestatus" className="label">{t.course.title}</h3>
        <span className="text-xs text-muted tabular">
          {fmt(t.common.updated, { time: formatWhen(c.updatedAt, getServices().clock.now(), t.common) })}
        </span>
      </div>
      <p className={`mt-2.5 flex items-center gap-3 text-[20px] font-bold tight ${style.text}`} role="status">
        <span className={`h-3 w-3 shrink-0 rounded-full ${style.dot}`} aria-hidden />
        {t.course[s.level]}
      </p>
      {s.flags.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {s.flags.map((f) => (
            <li key={f} className={`rounded-full px-3 py-1.5 text-sm font-bold ${style.soft} ${style.text}`}>
              {flagText(f)}
            </li>
          ))}
        </ul>
      )}
      {c.note && <p className="mt-2.5 text-[14px] text-muted">{c.note}</p>}
    </GlassCard>
  );
}
