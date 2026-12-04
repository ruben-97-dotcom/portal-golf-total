/**
 * Ekte tjenester mot Supabase. STUBBER: grensesnittene er på plass, implementasjonen kommer.
 *
 * TODO(Supabase):
 *  - Klient: @supabase/supabase-js med NEXT_PUBLIC_SUPABASE_URL / ANON_KEY (lib/config/env.ts).
 *    Bare klientkall – ingen server-only kode i det medlemmet ser (appen skal kunne pakkes med Capacitor).
 *  - Auth: Vipps Login via Supabase Auth (OIDC). Profil i `profiles`, medlemskap i `club_memberships`.
 *  - Banestatus: `course_status` med realtime-abonnement. Meldinger: `club_messages`.
 *  - Tabellene og RLS står i supabase/migrations/.
 */
import type { AuthService, ClubMessageService, CourseStatusService } from "../types";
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
