import type { CourseConditions } from "@/lib/domain/types";
import type { Clock, CourseStatusService } from "../types";
import { DEMO_CONDITIONS } from "./demoData";
import type { SharedStore } from "./sharedStore";

const OPEN: Omit<CourseConditions, "updatedAt"> = { open: true, winterGreens: false, trolleyBan: false, cartBan: false, workOnHoles: [], note: null };

/** Banestatus i demoen. Starter på DEMO_CONDITIONS, endres fra demopanelet (og senere klubbadmin). */
export class MockCourseStatusService implements CourseStatusService {
  private seeds = new Map<string, CourseConditions>();

  constructor(
    private store: SharedStore,
    private clock: Clock,
  ) {}

  private seed(slug: string): CourseConditions {
    let s = this.seeds.get(slug);
    if (!s) {
      // Oppdatert i dag kl. 07:00, som om greenkeeperen satte status før åpning.
      const morning = new Date(this.clock.now());
      morning.setHours(7, 0, 0, 0);
      s = { ...(DEMO_CONDITIONS[slug] ?? OPEN), updatedAt: morning.getTime() };
      this.seeds.set(slug, s);
    }
    return s;
  }

  snapshot(slug: string): CourseConditions {
    return this.store.get(`course.${slug}`, this.seed(slug));
  }
  subscribe(cb: () => void) {
    return this.store.subscribe(cb);
  }
  async update(slug: string, patch: Partial<Omit<CourseConditions, "updatedAt">>) {
    this.store.set(`course.${slug}`, { ...this.snapshot(slug), ...patch, updatedAt: this.clock.now() });
  }
}
