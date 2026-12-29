"use client";
import { useState } from "react";
import { useClub } from "@/components/club/ClubContext";
import { GlassCard } from "@/components/ui/GlassCard";
import { PillButton, PillLink, pillClass } from "@/components/ui/PillButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import type { Seller } from "@/lib/domain/packages";
import { fmt, type Dictionary } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { getServices } from "@/lib/services";
import { LivePage, LoadGate, useLoad } from "./parts";

/** Skjemaet som ren tekst, til e-post og utklippstavla. */
function formText(s: Dictionary["live"]["pakker"]["angrerett"], to: string[]): string {
  return [`${s.to}: ${to.join(", ")}`, "", s.statement, "", ...Object.values(s.fields).map((f) => `${f}: `)].join("\n");
}

export function RegretPage() {
  const club = useClub();
  const slug = club.syntriq!.slug;
  const s = useT().live.pakker.angrerett;
  const [shop, reload] = useLoad(slug, () => getServices().account.packages(slug));
  return (
    <LivePage title={s.title} lead={fmt(s.lead, { club: club.name })} back={`/${club.slug}/butikk`} bottom="nav">
      <GlassCard as="ul" className="m-0 flex list-disc flex-col gap-2 p-4 pl-9 text-[15px]">
        {s.points.map((p) => <li key={p}>{p}</li>)}
      </GlassCard>
      <GlassCard as="section" className="flex flex-col items-start gap-1 p-4">
        <b className="text-[17px] font-semibold">{s.easy}</b>
        <p className="m-0 mb-2 text-[14px] text-muted">{s.easyText}</p>
        <PillLink href={`/${club.slug}/meg/lommebok`}>{s.wallet}</PillLink>
      </GlassCard>
      <LoadGate of={shop} retry={reload}>{(data) => <Form seller={data.seller} />}</LoadGate>
    </LivePage>
  );
}

function Form({ seller }: { seller: Seller }) {
  const club = useClub();
  const s = useT().live.pakker.angrerett;
  const [copied, setCopied] = useState(false);
  const to = [seller.name || club.name, seller.orgNo && fmt(s.orgNo, { n: seller.orgNo }), seller.address, seller.phone, seller.email].filter(Boolean);
  const text = formText(s, to);
  return (
    <>
      <SectionHeader title={s.formTitle} className="mt-2" />
      <GlassCard as="section" className="flex flex-col gap-3 p-4 text-[14px]">
        <p className="m-0 text-muted">{s.formText}</p>
        <p className="m-0 border-t border-divider pt-3"><b className="font-semibold">{s.to}: </b>{to.join(", ")}</p>
        <p className="m-0">{s.statement}</p>
        <dl className="m-0 flex flex-col gap-2">
          {Object.entries(s.fields).map(([key, label]) => (
            <div key={key} className="flex items-end gap-2"><dt>{label}</dt><dd aria-hidden className="m-0 h-5 flex-1 border-b border-divider" /></div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {seller.email && <a href={`mailto:${seller.email}?subject=${encodeURIComponent(s.mailSubject)}&body=${encodeURIComponent(text)}`} className={pillClass("white", "md")}>{s.mail}</a>}
          <PillButton variant="glass" onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}>{s.copy}</PillButton>
        </div>
        <p role="status" className="m-0 empty:hidden">{copied && s.copied}</p>
      </GlassCard>
    </>
  );
}
