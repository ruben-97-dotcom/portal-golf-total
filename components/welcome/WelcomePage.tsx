"use client";
/* eslint-disable @next/next/no-img-element */
import { ClubkeyLogo } from "@/components/brand/ClubkeyLogo";
import { useClub } from "@/components/club/ClubContext";
import { ClubLogo } from "@/components/club/ClubLogo";
import { useAction, useProviders, useQuickLogin } from "@/components/live/AccountParts";
import { IconFace } from "@/components/ui/icons";
import { PillButton } from "@/components/ui/PillButton";
import { assetUrl } from "@/lib/assetUrl";
import type { AccountProvider } from "@/lib/domain/account";
import { useStatusBar } from "@/lib/hooks/useStatusBar";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { leaveTo } from "@/lib/leave";
import { getServices } from "@/lib/services";
import { WalkLink } from "./WalkLink";

const ORDER: readonly AccountProvider[] = ["google", "apple"];

/**
 * Forsiden for innlogging, foreløpig bare hos testkundene: Face ID eller fingeravtrykk når det er slått på her før, Google, Apple
 * (kommer), videre uten konto, og nederst turmodus for dem som går tur. Dekker bunnmenyen (globals.css: data-forside).
 */
export function WelcomePage({ note, onGuest, onSignedIn }: { note?: string | null; onGuest: () => void; onSignedIn?: () => void }) {
  const club = useClub();
  const s = useT().live.account;
  const providers = useProviders();
  const quick = useQuickLogin();
  const { busy, error, run } = useAction();
  useStatusBar("--ck-bg", "light");
  const known = !!quick?.ready && quick.known;

  const signIn = (p: AccountProvider) => run(async () => leaveTo(await getServices().account.start(p, `/${club.slug}/logg-inn`)));
  const face = () => run(async () => void ((await getServices().account.quickSignIn()) && onSignedIn?.()));
  return (
    <div data-forside className="fixed inset-0 z-50 overflow-x-hidden overflow-y-auto overscroll-contain bg-bg text-text">
      <div aria-hidden className="absolute inset-x-0 top-0 h-[62vh] overflow-hidden bg-sg-green">
        {club.images.hero && <img src={assetUrl(club.images.hero)} alt="" className="h-full w-full object-cover" />}
        <div className="absolute inset-0" style={{ background: "var(--ck-hero-overlay)" }} />
      </div>
      <main
        className="relative mx-auto flex min-h-full max-w-md flex-col justify-between gap-6 px-5"
        style={{ paddingTop: "calc(18px + env(safe-area-inset-top))", paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}
      >
        <div className="flex h-[38px] items-center"><ClubkeyLogo variant="negativ" height={24} /></div>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <span className="photo-text flex items-center gap-2.5 text-[15px] font-semibold"><ClubLogo club={club} size={34} />{club.name}</span>
            <h1 className="photo-text headline m-0 text-[40px] leading-none font-light">{known ? s.front.back : s.front.title}</h1>
            <p className="photo-text m-0 text-[15px] leading-snug text-white/90">{known ? s.front.backLead : s.front.lead}</p>
          </div>
          {(error ?? note) && <p role="alert" className="glass m-0 rounded-[18px] px-4 py-3 text-[14px]">{error ?? note}</p>}
          <div className="flex flex-col gap-2.5" aria-busy={busy}>
            {known && (
              <PillButton variant="green" size="lg" disabled={busy} className="w-full" onClick={face}>
                <IconFace size={22} />
                {s.front.quick}
              </PillButton>
            )}
            {ORDER.map((p) => {
              const on = !!providers?.includes(p);
              // Til svaret er her, står knappen klar uten «kommer snart», så den ikke blinker.
              const soon = providers !== undefined && !on;
              return (
                <PillButton key={p} size="lg" disabled={busy || !on} className={`relative w-full ${soon ? "!gap-1.5 !bg-white/16 !px-3 !text-[15px] whitespace-nowrap !text-white !opacity-100" : ""}`} onClick={() => signIn(p)}>
                  <img src={assetUrl(`/brand/${p}.svg`)} alt="" width={20} height={20} className={soon && p === "apple" ? "invert" : ""} />
                  {fmt(s.continueWith, { provider: s.provider[p] })}
                  {soon && <span className="rounded-full bg-white/18 px-2 py-0.5 text-[11px] font-semibold">{s.front.soon}</span>}
                </PillButton>
              );
            })}
            <button type="button" onClick={onGuest} className="min-h-11 text-[15px] font-semibold text-white underline decoration-white/40 underline-offset-4">{s.front.guest}</button>
          </div>
          <WalkLink />
        </div>
      </main>
    </div>
  );
}
