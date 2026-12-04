/**
 * Ekte tjenester mot Supabase. STUBBER: grensesnittene er på plass, implementasjonen kommer.
 *
 * TODO(Supabase):
 *  - Klient: @supabase/supabase-js med NEXT_PUBLIC_SUPABASE_URL / ANON_KEY (lib/config/env.ts).
 *    Bare klientkall – ingen server-only kode i det medlemmet ser (appen skal kunne pakkes med Capacitor).
 *  - Auth: Vipps Login via Supabase Auth (OIDC). Profil i `profiles`, medlemskap i `club_memberships`.
 *  - Banestatus: `course_status` med realtime-abonnement. Meldinger: `club_messages`.
 *  - I dag (forsiden): les fra `bookings`, `credit_balances`, `courses_offered` og SafeGolf-API-et.
 *  - Tabellene og RLS står i supabase/migrations/.
 */
import type { TodaySummary } from "@/lib/domain/types";
import type { AuthService, ClubMessageService, CourseStatusService, TodayService } from "../types";
import { notImplemented } from "./notImplemented";

export class SupabaseAuthService implements AuthService {
  snapshot() {
    return null;
  }
  subscribe() {
    return () => {};
  }
  signInWithVipps(): never {
    return notImplemented("Vipps Login");
  }
  signOut(): never {
    return notImplemented("Vipps Login");
  }
}

export class SupabaseCourseStatusService implements CourseStatusService {
  snapshot(): never {
    return notImplemented("Banestatus fra Supabase");
  }
  subscribe() {
    return () => {};
  }
  update(): never {
    return notImplemented("Banestatus til Supabase");
  }
}

export class SupabaseClubMessageService implements ClubMessageService {
  snapshot() {
    return [];
  }
  subscribe() {
    return () => {};
  }
}

const EMPTY_TODAY: TodaySummary = { nextBooking: null, modules: {}, safegolf: null };

/** Stubb: ingen booking, ingen status og ingen SafeGolf-tall før de ekte tjenestene finnes. Flisene viser da standardteksten. */
export class SupabaseTodayService implements TodayService {
  snapshot() {
    return EMPTY_TODAY;
  }
  subscribe() {
    return () => {};
  }
}
