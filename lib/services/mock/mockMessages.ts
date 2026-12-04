import type { ClubMessage } from "@/lib/domain/types";
import type { ClubMessageService, Clock } from "../types";
import { DEMO_MESSAGES } from "./demoData";

export class MockClubMessageService implements ClubMessageService {
  private cache = new Map<string, readonly ClubMessage[]>();
  constructor(private clock: Clock) {}

  snapshot(slug: string): readonly ClubMessage[] {
    let list = this.cache.get(slug);
    if (!list) {
      const now = this.clock.now();
      list = (DEMO_MESSAGES[slug] ?? []).map(({ minutesAgo, ...m }) => ({ ...m, clubSlug: slug, createdAt: now - minutesAgo * 60_000 }));
      this.cache.set(slug, list);
    }
    return list;
  }
  subscribe() {
    return () => {};
  }
}
