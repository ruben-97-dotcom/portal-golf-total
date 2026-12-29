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
import { createPayApi, createRpc, createPortalApi } from "./real/syntriqClient";
import { readTrackman, writeTrackman } from "@/lib/hooks/useTrackman";
import { CLUBKEY_SLUG, SyntriqAiTrainerService } from "./real/syntriqAiTrainer";
import { SyntriqCourseStatusService } from "./real/syntriqCourseStatus";
import { createAccountApi, SyntriqAccountService } from "./real/syntriqAccount";
import { SyntriqBonusService, SyntriqCheckInScreenService } from "./real/syntriqBonus";
import { SyntriqPortalService } from "./real/syntriqPortal";
import { SyntriqWalletService } from "./real/syntriqWallet";
import { SyntriqTodayService } from "./real/syntriqToday";
import { devicePosition } from "./real/devicePosition";
import { SyntriqSafeGolfService } from "./real/syntriqSafeGolf";
import { SyntriqStoreScreenService } from "./real/syntriqStoreScreen";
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

  // Klubber som er koblet til Syntriq-portalen bruker den også i demomodus (testkunden «Golf Test»).
  const rpc = createRpc(env.syntriqUrl, env.syntriqKey);
  const payApi = createPayApi(env.syntriqUrl, env.syntriqKey);
  const webOrigin = () => env.apiBase || window.location.origin;
  const portal = new SyntriqPortalService(rpc, clock, undefined, payApi, webOrigin, createPortalApi(env.syntriqPortal, "ovelser"));
  const aiTrainer = new SyntriqAiTrainerService(rpc, payApi, createPortalApi(env.syntriqPortal, "ai-trener"), portal, webOrigin);
  const account = new SyntriqAccountService(createAccountApi(env.syntriqUrl, env.syntriqKey), portal, () => [CLUBKEY_SLUG, ...clubs.list().flatMap((c) => (c.syntriq ? [c.syntriq.slug] : []))],
    undefined, undefined, undefined, (club) => clubs.get(club)?.syntriq?.slug);
  account.numbers = { read: readTrackman, write: writeTrackman };
  const bonus = new SyntriqBonusService(account, clock);
  const wallet = new SyntriqWalletService(account, portal, clock);
  portal.onBooked = () => {
    bonus.expire();
    wallet.expire();
    void account.sync();
  };
  portal.clubs = () => clubs.list();
  portal.memberKey = (slug) => account.memberKey(slug);
  // Egen klient: SafeGolf deler aldri noe med den som bestiller og kan sende med en økt.
  const safegolf = new SyntriqSafeGolfService(createRpc(env.syntriqUrl, env.syntriqKey), clock, devicePosition);

  const storeScreen = new SyntriqStoreScreenService(rpc);
  const checkInScreen = new SyntriqCheckInScreenService(rpc);

  if (!env.demoMode) {
    return {
      mode: "production",
      clock,
      clubs,
      preferences,
      auth: new SupabaseAuthService(),
      account,
      courseStatus: new SyntriqCourseStatusService(rpc, clubs, new SupabaseCourseStatusService()),
      messages: new SupabaseClubMessageService(),
      today: new SyntriqTodayService(rpc, clock, clubs, new SupabaseTodayService()),
      weather,
      portal,
      aiTrainer,
      safegolf,
      storeScreen,
      bonus,
      wallet,
      checkInScreen,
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
    account,
    courseStatus: new SyntriqCourseStatusService(rpc, clubs, new MockCourseStatusService(store, clock)),
    messages: new MockClubMessageService(clock),
    today: new SyntriqTodayService(rpc, clock, clubs, new MockTodayService(clock, clubs)),
    weather,
    portal,
    aiTrainer,
    safegolf,
    storeScreen,
    bonus,
    wallet,
    checkInScreen,
    demo: { reset: () => store.clear(), setMember: (slug, member) => auth.setMembership(slug, member) },
  };
}

let instance: Services | null = null;

/** Klient-singleton. Kall bare fra klientkomponenter. */
export function getServices(): Services {
  if (!instance) instance = createServices();
  return instance;
}
