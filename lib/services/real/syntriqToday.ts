import { isoDate, osloTime, parseCartDay, parseClock, parseCourses, parseTimeResources, startOptions } from "@/lib/domain/portal";
import type { ModuleId, ModuleStatus, TodaySummary } from "@/lib/domain/types";
import type { Clock, ClubRepository, TodayService } from "../types";
import type { Rpc } from "./syntriqClient";

const REFRESH_MS = 60_000;
const EMPTY: TodaySummary = { nextBooking: null, modules: {}, safegolf: null };

/** Statuslinjene på forsiden fra portalen: neste ledige simulator i dag, golfbiler ledige nå og plasser på neste kurs. */
export async function loadToday(rpc: Rpc, slug: string, now: number): Promise<TodaySummary> {
  const iso = isoDate(new Date(now));
  const [club, times, carts, courses] = await Promise.all([
    rpc("public_clubkey_klubb", { p_slug: slug }),
    rpc("public_get_golf_modul", { p_slug: slug, p_modul: "sim" }),
    rpc("public_clubkey_golfbil", { p_slug: slug, p_dato: iso }),
    rpc("public_get_courses", { p_slug: slug }),
  ]);
  if ((club as { aktiv?: boolean } | null)?.aktiv !== true) return EMPTY;
  const modules: Partial<Record<ModuleId, ModuleStatus>> = {};
  const next = (kind: "simulator" | "protime") => {
    const o = startOptions(parseTimeResources(times, kind), iso, now).find((x) => x.free.length > 0);
    return o && osloTime(iso, o.min);
  };
  const sim = next("simulator");
  if (sim) modules.simulator = { kind: "freeFrom", at: sim };
  const pro = next("protime");
  if (pro) modules.protime = { kind: "nextSlot", at: pro };
  // Den første ledige, enten det er for 9 eller 18 hull.
  const cart = (parseCartDay(carts) ?? []).flatMap((o) => o.slots.filter((s) => s.free > 0).map((s) => osloTime(iso, parseClock(s.start) ?? 0))).filter((at) => at > now);
  if (cart.length) modules.golfbil = { kind: "freeFrom", at: Math.min(...cart) };
  const course = parseCourses(courses, iso).find((c) => c.open && c.seatsLeft !== null);
  if (course) modules.kurs = { kind: "seatsLeft", count: course.seatsLeft! };
  return { ...EMPTY, modules };
}

/** Forsidens tall fra portalen for koblede klubber, ellers fra `rest`. Uten svar vises ingen tall, aldri oppdiktede. */
export class SyntriqTodayService implements TodayService {
  private data = new Map<string, { value: TodaySummary; at: number }>();
  private listeners = new Set<() => void>();

  constructor(
    private rpc: Rpc,
    private clock: Clock,
    private clubs: ClubRepository,
    private rest: TodayService,
  ) {}

  snapshot(slug: string, profileId: string | null): TodaySummary {
    const portal = this.clubs.get(slug)?.syntriq;
    if (!portal) return this.rest.snapshot(slug, profileId);
    const now = this.clock.now();
    let e = this.data.get(slug);
    if (!e || now - e.at > REFRESH_MS) {
      e = { value: e?.value ?? EMPTY, at: now };
      this.data.set(slug, e);
      void loadToday(this.rpc, portal.slug, now)
        .catch(() => EMPTY)
        .then((value) => {
          this.data.set(slug, { value, at: now });
          this.listeners.forEach((l) => l());
        });
    }
    return e.value;
  }
  subscribe(cb: () => void) {
    this.listeners.add(cb);
    const off = this.rest.subscribe(cb);
    return () => {
      off();
      this.listeners.delete(cb);
    };
  }
}
