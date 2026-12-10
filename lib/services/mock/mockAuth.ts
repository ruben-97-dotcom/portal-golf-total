import type { AuthSession } from "@/lib/domain/types";
import type { AuthService, Clock } from "../types";
import type { SharedStore } from "./sharedStore";

/** Demopersonen. Vipps Login gir navn og telefonnummer; i demoen er det alltid Ola. */
export const DEMO_PROFILE = { id: "p-ola", firstName: "Ola", lastName: "Nordmann", phone: "+47 400 00 000" } as const;

/** Mock av Vipps Login: ett trykk, så er man Ola Nordmann, medlem i klubben man logget inn fra. */
export class MockAuthService implements AuthService {
  constructor(
    private store: SharedStore,
    private clock: Clock,
  ) {}

  snapshot(): AuthSession | null {
    return this.store.get<AuthSession | null>("auth", null);
  }
  subscribe(cb: () => void) {
    return this.store.subscribe(cb);
  }
  async signInWithVipps(clubSlug: string): Promise<AuthSession> {
    await new Promise((r) => setTimeout(r, 300)); // føles som et nettverkskall
    const prev = this.snapshot();
    const memberships = [...new Set([...(prev?.profile.memberships ?? []), clubSlug])];
    const session: AuthSession = { profile: { ...DEMO_PROFILE, memberships }, signedInAt: this.clock.now() };
    this.store.set("auth", session);
    return session;
  }
  /** Demo: medlem eller gjest i klubben. Gjør ingenting når ingen er logget inn. */
  setMembership(clubSlug: string, member: boolean) {
    const prev = this.snapshot();
    if (!prev) return;
    const rest = prev.profile.memberships.filter((m) => m !== clubSlug);
    this.store.set("auth", { ...prev, profile: { ...prev.profile, memberships: member ? [...rest, clubSlug] : rest } });
  }
  async signOut() {
    this.store.set("auth", null);
  }
}
