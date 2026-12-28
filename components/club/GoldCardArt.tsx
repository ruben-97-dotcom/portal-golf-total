import type { ClubConfig } from "@/lib/domain/types";
import { ClubLogo } from "./ClubLogo";

/**
 * Det gylne kortet som stikker opp over GoldOfferCard (132 × 84, rotert −7°): merkelapp, klubbens logo, ti baller
 * på rad og klubbnavnet. Uten baller når pakken ikke har noen. Ren pynt (aria-hidden i GoldOfferCard).
 */
export function GoldCardArt({ club, label, balls = true }: { club: ClubConfig; label: string; balls?: boolean }) {
  return (
    <span className="bg-gold flex h-[84px] w-[132px] -rotate-[7deg] flex-col justify-between rounded-[12px] px-3 py-2.5 text-gold-ink shadow-gold-card">
      <span className="flex items-center justify-between">
        <span className="text-[9px] font-extrabold tracking-[0.14em] uppercase">{label}</span>
        <ClubLogo club={club} size={18} />
      </span>
      <span className="flex gap-0.5">
        {balls && Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="bg-ball h-[9px] w-[9px] rounded-full shadow-ball" />
        ))}
      </span>
      <span className="truncate text-[8px] font-bold uppercase opacity-70">{club.name}</span>
    </span>
  );
}
