/**
 * ÉTT sted der implementasjoner velges. UI bruker bare `getServices()` (og hookene i lib/hooks/).
 *
 *   Uten NEXT_PUBLIC_SUPABASE_URL/ANON_KEY, eller med NEXT_PUBLIC_DEMO_MODE=true → mock-tjenester + demopanel.
 *
 * TODO(Supabase): de ekte tjenestene i ./real/ er stubber. Klubbene kommer fra config/clubs også i drift
 * til tabellen `clubs` er tatt i bruk.
 */
import { env } from "@/lib/config/env";
import { LocalPreferenceStore } from "./mock/localPreferences";
import { MockAuthService } from "./mock/mockAuth";
import { MockCourseStatusService } from "./mock/mockCourseStatus";
import { MockClubMessageService } from "./mock/mockMessages";
import { SharedStore } from "./mock/sharedStore";
import { StaticClubRepository } from "./mock/staticClubs";
import { MockTodayService } from "./mock/mockToday";
import { MockWeatherService } from "./mock/mockWeather";
import { SupabaseAuthService, SupabaseClubMessageService, SupabaseCourseStatusService, SupabaseTodayService } from "./real/supabase";
import { systemClock } from "./real/systemClock";
import { YrWeatherService } from "./real/yrWeather";
import type { Services } from "./types";

export type { Services } from "./types";

function createServices(): Services {
  const clock = systemClock;
  const clubs = new StaticClubRepository();
  const preferences = new LocalPreferenceStore();
  // Været er ekte (Yr) også i demomodus; bare den frittstående demofilen bruker fast demovær.
  const weather = env.weatherDemo ? new MockWeatherService() : new YrWeatherService(clock, env.apiBase);

  if (!env.demoMode) {
    return {
      mode: "production",
      clock,
      clubs,
      preferences,
      auth: new SupabaseAuthService(),
      courseStatus: new SupabaseCourseStatusService(),
      messages: new SupabaseClubMessageService(),
      today: new SupabaseTodayService(),
      weather,
      demo: null,
    };
  }

  const store = new SharedStore();
  const auth = new MockAuthService(store, clock);
  return {
    mode: "demo",
    clock,
    clubs,
    preferences,
    auth,
    courseStatus: new MockCourseStatusService(store, clock),
    messages: new MockClubMessageService(clock),
    today: new MockTodayService(clock, clubs),
    weather,
    demo: { reset: () => store.clear(), setMember: (slug, member) => auth.setMembership(slug, member) },
  };
}

let instance: Services | null = null;

/** Klient-singleton. Kall bare fra klientkomponenter. */
export function getServices(): Services {
  if (!instance) instance = createServices();
  return instance;
}
