import { BookingRejected } from "@/lib/domain/portal";
import { parseStoreFeed, type StoreAction, type StoreFeed } from "@/lib/domain/storeScreen";
import type { StoreScreenService } from "../types";
import { PortalUnavailable, type Rpc } from "./syntriqClient";
import { browserStorage, type KeyValue } from "./syntriqPortal";

const KEY = "clubkey.butikkskjerm";

/** Bestillingsskjermen mot portalen. Nøkkelen ligger bare på denne skjermen, og klubben kan koble den fra når som helst. */
export class SyntriqStoreScreenService implements StoreScreenService {
  constructor(
    private rpc: Rpc,
    private storage: KeyValue = browserStorage,
  ) {}

  private key() {
    return this.storage.get(KEY) ?? "";
  }
  paired() {
    return this.key() !== "";
  }
  async pair(code: string) {
    const r = (await this.rpc("public_butikkskjerm_koble", { p_kode: code })) as { ok?: boolean; error?: string; nokkel?: string } | null;
    if (!r?.ok || !r.nokkel) throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable("koble");
    this.storage.set(KEY, r.nokkel);
  }
  private read(raw: unknown): StoreFeed | null {
    const r = raw as { ok?: boolean; ukjent?: boolean; error?: string } | null;
    if (r?.ok) return parseStoreFeed(r);
    if (r?.ukjent) {
      // Bare når portalen selv sier at skjermen er koblet fra. Dårlig nett rører aldri nøkkelen.
      this.storage.set(KEY, "");
      return null;
    }
    throw r?.error ? new BookingRejected(r.error) : new PortalUnavailable("skjerm");
  }
  async load() {
    return this.read(await this.rpc("public_butikkskjerm", { p_nokkel: this.key() }));
  }
  async act(orderId: string, action: StoreAction, lineId?: string) {
    return this.read(await this.rpc("public_butikkskjerm_gjor", { p_nokkel: this.key(), p_ordre: orderId, p_handling: action, ...(lineId ? { p_linje: lineId } : {}) }));
  }
}
