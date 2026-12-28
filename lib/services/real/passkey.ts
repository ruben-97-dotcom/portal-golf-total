/**
 * Passnøkler i nettleseren (WebAuthn): telefonen viser Face ID, fingeravtrykk eller skjermlåsen selv. Appen får aldri
 * vite noe om ansiktet eller fingeren, bare en signatur serveren kan kontrollere.
 */
export interface PasskeyDevice {
  available(): Promise<boolean>;
  create(o: { challenge: string; rp: string; userId: string; userName: string; exclude: readonly string[] }): Promise<Record<string, unknown>>;
  get(o: { challenge: string; rp: string }): Promise<Record<string, unknown>>;
}

const url = (b: ArrayBuffer | null) => btoa(String.fromCharCode(...new Uint8Array(b ?? new ArrayBuffer(0)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export const browserPasskeys: PasskeyDevice = {
  async available() {
    if (typeof PublicKeyCredential === "undefined") return false;
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
  },
  async create({ challenge, rp, userId, userName, exclude }) {
    const c = (await navigator.credentials.create({
      publicKey: {
        challenge: bytes(challenge),
        rp: { id: rp, name: "Clubkey" },
        user: { id: new TextEncoder().encode(userId), name: userName, displayName: userName },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        excludeCredentials: exclude.map((id) => ({ type: "public-key" as const, id: bytes(id) })),
        authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "required", userVerification: "required" },
      },
    })) as PublicKeyCredential;
    const r = c.response as AuthenticatorAttestationResponse;
    return { id: url(c.rawId), nokkel: url(r.getPublicKey()), algoritme: r.getPublicKeyAlgorithm(), klientdata: url(r.clientDataJSON) };
  },
  async get({ challenge, rp }) {
    const c = (await navigator.credentials.get({ publicKey: { challenge: bytes(challenge), rpId: rp, userVerification: "required" } })) as PublicKeyCredential;
    const r = c.response as AuthenticatorAssertionResponse;
    return { id: url(c.rawId), klientdata: url(r.clientDataJSON), autentisering: url(r.authenticatorData), signatur: url(r.signature) };
  },
};

/** Lukket man boksen selv, er det ikke en feil. (InvalidStateError: nøkkelen finnes alt på telefonen.) */
export const wasDismissed = (e: unknown) => e instanceof Error && (e.name === "NotAllowedError" || e.name === "AbortError");
export const alreadyThere = (e: unknown) => e instanceof Error && e.name === "InvalidStateError";
