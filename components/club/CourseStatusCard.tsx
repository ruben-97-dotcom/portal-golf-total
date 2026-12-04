"use client";
import { formatHoleList, summarizeCourse, type CourseFlag } from "@/lib/domain/courseStatus";
import type { CourseLevel } from "@/lib/domain/types";
import { formatWhen } from "@/lib/format";
import { useCourseConditions } from "@/lib/hooks/useServices";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { Card } from "@/components/ui/Card";
import { useClub } from "./ClubContext";

const LEVEL: Record<CourseLevel, { dot: string; soft: string; text: string }> = {
  open: { dot: "bg-go", soft: "bg-go-soft", text: "text-go" },
  restricted: { dot: "bg-caution", soft: "bg-caution-soft", text: "text-caution" },
  closed: { dot: "bg-stop", soft: "bg-stop-soft", text: "text-stop" },
};

/** Dagens banestatus øverst på klubbforsiden. Farge betyr status (samme farger som golfbilskjermen). */
export function CourseStatusCard() {
  const club = useClub();
  const t = useT();
  const c = useCourseConditions(club.slug);

  if (!c) return <div className="h-[132px] animate-pulse rounded-[24px] bg-surface shadow-card" aria-busy />;

  const s = summarizeCourse(c);
  const style = LEVEL[s.level];
  const flagText = (f: CourseFlag) =>
    f === "work" ? fmt(t.course.work, { holes: formatHoleList(s.workOnHoles, t.common.and) }) : t.course[f];

  return (
    <Card aria-labelledby="banestatus" className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="banestatus" className="label">{t.course.title}</h2>
        <span className="text-xs text-ink-3 tabular">
          {fmt(t.common.updated, { time: formatWhen(c.updatedAt, getServices().clock.now(), t.common) })}
        </span>
      </div>
      <p className={`mt-3 flex items-center gap-3 text-[22px] font-extrabold tight ${style.text}`} role="status">
        <span className={`h-3.5 w-3.5 shrink-0 rounded-full ${style.dot}`} aria-hidden />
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
      {c.note && <p className="mt-3 text-[15px] text-ink-2">{c.note}</p>}
    </Card>
  );
}
