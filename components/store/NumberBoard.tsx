import type { StoreOrder } from "@/lib/domain/storeScreen";
import { fmt } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";

/** Skjermen kundene ser: bare numre, aldri navn. */
export function NumberBoard({ preparing, ready, pickupPlace }: { preparing: StoreOrder[]; ready: StoreOrder[]; pickupPlace: string }) {
  const t = useT();
  const s = t.store.board;
  // Sist klar først, så det nye nummeret er øverst.
  const newest = [...ready].reverse();
  // Leveres noe ut et annet sted, står stedet under hvert nummer i stedet for øverst.
  const split = ready.some((o) => o.pickupPlace !== pickupPlace);
  return (
    <div className="grid flex-1 gap-5 md:grid-cols-[2fr_1fr]">
      <section aria-live="polite" className="flex flex-col gap-4 rounded-[28px] bg-sg-green p-6">
        <h2 className="m-0 text-[clamp(26px,3vw,46px)] font-bold">{s.ready}</h2>
        {pickupPlace && !split && <p className="m-0 -mt-3 text-[clamp(16px,1.6vw,26px)] text-white/85">{fmt(t.live.butikk.pickAt, { place: pickupPlace })}</p>}
        {newest.length === 0 && <p className="m-0 text-[20px] text-white/75">{s.none}</p>}
        <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(45%, 210px), 1fr))" }}>
          {newest.map((o) => (
            <span key={o.id} className="flex flex-col items-center gap-2 rounded-[24px] bg-sg-signal px-3 py-5 text-center text-sg-green-deep">
              <b className="text-[clamp(60px,8vw,130px)] leading-none font-bold tabular">{o.nr}</b>
              {split && <span className="text-[clamp(16px,1.6vw,26px)] leading-tight font-semibold">{o.pickupPlace}</span>}
            </span>
          ))}
        </div>
      </section>
      <section className="glass flex flex-col gap-4 rounded-[28px] p-6">
        <h2 className="m-0 text-[clamp(22px,2.2vw,34px)] font-semibold">{s.preparing}</h2>
        <div className="flex flex-wrap gap-x-6 gap-y-3 text-[clamp(34px,4vw,64px)] leading-none font-semibold text-white/85 tabular">
          {preparing.map((o) => <span key={o.id}>{o.nr}</span>)}
        </div>
      </section>
    </div>
  );
}
