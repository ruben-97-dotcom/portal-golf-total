/** For ekte tjenester som ikke er koblet til ennå. Kaster med en tydelig melding. */
export function notImplemented(what: string): never {
  throw new Error(`${what} er ikke koblet til ennå (se TODO i lib/services/real/).`);
}
