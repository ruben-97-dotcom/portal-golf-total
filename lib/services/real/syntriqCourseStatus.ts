import { parseCourseStatus } from "@/lib/domain/portal";
import type { CourseConditions } from "@/lib/domain/types";
import type { ClubRepository, CourseStatusService } from "../types";
import type { Rpc } from "./syntriqClient";

const REFRESH_MS = 60_000;

/** Banestatus fra portalen for klubber som er koblet til den, ellers fra `rest`. Hentes på nytt hvert minutt. */
export class SyntriqCourseStatusService implements CourseStatusService {
  private data = new Map<string, CourseConditions>();
  private asked = new Set<string>();
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private rpc: Rpc,
    private clubs: ClubRepository,
    private rest: CourseStatusService,
  ) {}

  private async load(slug: string) {
    try {
      const next = parseCourseStatus(await this.rpc("public_get_course_status", { p_slug: this.clubs.get(slug)!.syntriq!.slug }));
      if (!next || JSON.stringify(next) === JSON.stringify(this.data.get(slug))) return;
      this.data.set(slug, next);
      this.listeners.forEach((l) => l());
    } catch {
      // Uten nett beholder vi det vi har; neste runde prøver igjen.
    }
  }

  snapshot(slug: string): CourseConditions | undefined {
    if (!this.clubs.get(slug)?.syntriq) return this.rest.snapshot(slug);
    if (!this.asked.has(slug)) {
      this.asked.add(slug);
      void this.load(slug);
    }
    return this.data.get(slug);
  }
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    this.timer ??= setInterval(() => this.asked.forEach((s) => void this.load(s)), REFRESH_MS);
    const off = this.rest.subscribe(cb);
    return () => {
      off();
      this.listeners.delete(cb);
      if (!this.listeners.size && this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    };
  }
  async update(slug: string, patch: Partial<Omit<CourseConditions, "updatedAt">>) {
    // Koblede klubber setter banestatus i portalen, aldri herfra.
    if (!this.clubs.get(slug)?.syntriq) await this.rest.update(slug, patch);
  }
}
