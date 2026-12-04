/**
 * Lagring for mock-tjenestene: JSON i localStorage, delt mellom vinduer på samme adresse.
 *
 * Demosiden viser appen i en iframe og har panelet utenfor. Begge har sine egne tjenesteinstanser,
 * men leser og skriver her, og `storage`-hendelsen sier fra til det andre vinduet. Slik virker
 * «Logg inn», «Golfbilforbud» og senere ordreskjermen i en annen fane uten noen server.
 * På serveren (og uten localStorage) faller den tilbake på minnet.
 */
const PREFIX = "clubkey.demo.";

type Listener = () => void;

export class SharedStore {
  private memory = new Map<string, string>();
  private cache = new Map<string, unknown>();
  private listeners = new Set<Listener>();

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (e) => {
        if (e.key === null || e.key.startsWith(PREFIX)) {
          this.cache.clear();
          this.emit();
        }
      });
    }
  }

  private raw(key: string): string | null {
    try {
      if (typeof localStorage !== "undefined") return localStorage.getItem(PREFIX + key);
    } catch {
      // Privat modus eller blokkert lagring: bruk minnet.
    }
    return this.memory.get(key) ?? null;
  }

  /** Samme objekt tilbake så lenge verdien ikke er endret (stabil referanse for React). */
  get<T>(key: string, fallback: T): T {
    if (this.cache.has(key)) return this.cache.get(key) as T;
    const raw = this.raw(key);
    let value = fallback;
    if (raw !== null) {
      try {
        value = JSON.parse(raw) as T;
      } catch {
        value = fallback;
      }
    }
    this.cache.set(key, value);
    return value;
  }

  set<T>(key: string, value: T): void {
    const raw = JSON.stringify(value);
    this.memory.set(key, raw);
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(PREFIX + key, raw);
    } catch {
      // Se raw().
    }
    this.cache.set(key, value);
    this.emit();
  }

  /** Sletter alt demoen har lagret. */
  clear(): void {
    try {
      if (typeof localStorage !== "undefined") {
        for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
      }
    } catch {
      // Se raw().
    }
    this.memory.clear();
    this.cache.clear();
    this.emit();
  }

  subscribe(cb: Listener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit() {
    for (const l of this.listeners) l();
  }
}
