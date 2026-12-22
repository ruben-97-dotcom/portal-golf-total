"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { useAccount } from "@/lib/hooks/useServices";
import { useT } from "@/lib/i18n/useT";
import { behindPhone } from "@/lib/phoneFrame";
import { getServices } from "@/lib/services";
import { ClubChooser, LoginButtons, useAction, useProviders } from "./AccountParts";
import { LivePage, Note } from "./parts";

/**
 * `/logg-inn`: hit kommer man tilbake fra Apple og Google med en engangskode etter # i adressen. Så velger man hvilke
 * klubber man er medlem i, eller at man ikke er medlem. Den samme siden brukes til å endre klubbene (fra Meg).
 */
export function LoginPage() {
  const club = useClub();
  const router = useRouter();
  const s = useT().live.account;
  const account = useAccount();
  const providers = useProviders();
  const { busy, error, run } = useAction();
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    // På PC tegnes siden først i hele vinduet og så i telefonen. Bare telefonen skal bruke koden.
    if (behindPhone()) return;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const code = hash.get("kode");
    const failed = hash.get("feil");
    if (!code && !failed) return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (failed) setNote(failed === "avbrutt" ? s.cancelled : s.failed);
    else void run(async () => void (await getServices().account.finish(code!)));
    // Bare når siden åpnes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const me = `/${club.slug}/meg`;
  const ready = account && !busy;
  return (
    <LivePage title={ready ? s.clubsTitle : s.title} lead={ready ? s.clubsLead : s.lead} back={me}>
      {busy || account === undefined ? (
        <div className="glass h-[180px] animate-pulse rounded-[22px]" aria-busy aria-label={s.finishing} />
      ) : account ? (
        <ClubChooser account={account} onDone={() => router.push(me)} />
      ) : (
        <>
          {(error ?? note) && <p role="alert" className="glass m-0 rounded-[18px] px-4 py-3 text-[14px]">{error ?? note}</p>}
          {providers?.length === 0 && <Note>{s.unavailable}</Note>}
          {!!providers?.length && (
            <GlassCard className="flex flex-col gap-3 p-4">
              <LoginButtons providers={providers} />
              <p className="m-0 text-[12px] text-muted">{s.optional}</p>
            </GlassCard>
          )}
        </>
      )}
    </LivePage>
  );
}
