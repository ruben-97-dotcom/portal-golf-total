/** Pakkene i butikken: rangeballer, simulatortid og protimer til én pris, bare for medlemmer klubben har bekreftet. Alt avgjøres på serveren. */

export interface PackageContents {
  buckets: number;
  /** Hvilken bøtte, f.eks. «Medium kurv». */
  bucketName: string;
  simulatorMin: number;
  lessonMin: number;
  /** Når timene kan brukes. 1 = mandag, null = alle dager. */
  weekdays: readonly number[] | null;
  from: string | null;
  until: string | null;
}
export interface ShopPackage extends PackageContents {
  id: string;
  name: string;
  text: string;
  image: string | null;
  priceNok: number;
  /** Hva det samme koster hver for seg, når det er mer enn pakken. */
  ordinaryNok: number | null;
  validDays: number;
  /** Siste dag den selges, «2027-01-31». */
  saleEnds: string | null;
  /** Følger med kjøpet. Har klubben endret pakken i mellomtiden, avviser serveren det. */
  version: string;
  state: "ok" | "soldOut" | "max";
}
export interface MyPackage extends PackageContents {
  id: string;
  name: string;
  /** Kan brukes til dette tidspunktet (midnatt etter den siste dagen). */
  expiresAt: number;
}
/** Hvem man kjøper av. Står på kjøpssiden og i angreskjemaet. */
export interface Seller {
  name: string;
  orgNo: string;
  address: string;
  phone: string;
  email: string;
}
export interface PackageShop {
  on: boolean;
  member: boolean;
  /** Klubben tar betalt i appen. */
  payable: boolean;
  /** Hvor mange pakker medlemmene kan velge mellom. Det eneste andre enn medlemmer får vite. */
  count: number;
  packages: ShopPackage[];
  mine: MyPackage[];
  /** Siste dag man kan angre et kjøp gjort i dag, «2027-01-12». null når serveren ikke sier det: da kan man ikke kjøpe. */
  regretUntil: string | null;
  seller: Seller;
}
export const NO_PACKAGES: PackageShop = { on: false, member: false, payable: false, count: 0, packages: [], mine: [], regretUntil: null, seller: { name: "", orgNo: "", address: "", phone: "", email: "" } };

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown) => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const clock = (v: unknown) => (/^\d\d:\d\d/.test(str(v)) ? str(v).slice(0, 5) : null);

/** «2027-01-12», ellers null. */
export const dayOf = (v: unknown): string | null => (/^\d{4}-\d\d-\d\d$/.test(str(v)) ? str(v) : null);

const contents = (p: Json): PackageContents => ({
  buckets: num(p.botter), bucketName: str(p.botte), simulatorMin: num(p.simulator_min), lessonMin: num(p.protime_min),
  weekdays: Array.isArray(p.bruk_ukedager) && p.bruk_ukedager.length ? p.bruk_ukedager.filter((d): d is number => typeof d === "number") : null,
  from: clock(p.bruk_fra), until: clock(p.bruk_til),
});

export function parsePackages(raw: unknown): PackageShop {
  const r = obj(raw);
  if (r.paa !== true) return NO_PACKAGES;
  const seller = obj(r.selger);
  return {
    regretUntil: dayOf(r.angre_til), seller: { name: str(seller.navn), orgNo: str(seller.orgnr), address: str(seller.adresse), phone: str(seller.telefon), email: str(seller.epost) },
    on: true, member: r.medlem === true, payable: r.betaling === true, count: num(r.antall),
    packages: list(r.pakker).filter((p) => str(p.id) && num(p.pris_ore) > 0).map((p) => ({
      ...contents(p), id: str(p.id), name: str(p.navn), text: str(p.beskrivelse), image: str(p.bilde) || null, priceNok: num(p.pris_ore) / 100,
      ordinaryNok: num(p.vanlig_ore) > num(p.pris_ore) ? num(p.vanlig_ore) / 100 : null,
      validDays: num(p.gyldig_dager), saleEnds: str(p.salg_til) || null, version: str(p.versjon),
      state: p.stopp === "maks" ? "max" : p.stopp ? "soldOut" : "ok",
    })),
    mine: list(r.mine).flatMap((p) => {
      const expiresAt = Date.parse(str(p.gyldig_til));
      return Number.isNaN(expiresAt) ? [] : [{ ...contents(p), id: str(p.id), name: str(p.navn), expiresAt }];
    }),
  };
}

/** «12 måneder» når det går opp, ellers antall dager. */
export function validFor(days: number): { n: number; unit: "months" | "days" } {
  const months = Math.round(days / 30.4);
  return days >= 60 && Math.abs(months * 30.4 - days) <= 3 ? { n: months, unit: "months" } : { n: days, unit: "days" };
}
