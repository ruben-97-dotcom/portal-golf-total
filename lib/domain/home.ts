import type { ClubConfig, ModuleId, ModuleStatus, TodaySummary } from "./types";

/**
 * Overskriften på forsiden er klubbnavnet, og det siste ordet får aksentfargen:
 * «Nordvegen Golfklubb» → ["Nordvegen", "Golfklubb"]. Ett ord → [ord, ""].
 */
export function splitClubName(name: string): [first: string, last: string] {
  const words = name.trim().split(/\s+/);
  if (words.length < 2) return [words[0] ?? "", ""];
  return [words.slice(0, -1).join(" "), words[words.length - 1] ?? ""];
}

/** Tallboksene under kortene. Hver er et modultall fra dagens oversikt. */
export type HomeStatId = "balance" | "carts" | "simulator" | "courses";
export type HomeStat = { id: HomeStatId; status: ModuleStatus };

const SOURCE: Record<HomeStatId, { module: ModuleId; kind: ModuleStatus["kind"] }> = {
  balance: { module: "ballmaskin", kind: "balance" },
  carts: { module: "golfbil", kind: "freeCount" },
  simulator: { module: "simulator", kind: "freeFrom" },
  courses: { module: "kurs", kind: "seatsLeft" },
};

/**
 * Tre tall på forsiden. Utlogget: ledige golfbiler, når simulatoren er ledig, kurs med plass.
 * Innlogget: saldo på ballmaskinen, ledige golfbiler, og (siden HCP ikke finnes ennå) kurs med plass.
 * Moduler klubben ikke har, eller som mangler tall, hoppes over, og neste i lista tar plassen.
 */
export function homeStats(club: ClubConfig, today: TodaySummary, signedIn: boolean): HomeStat[] {
  const order: HomeStatId[] = signedIn ? ["balance", "carts", "courses", "simulator"] : ["carts", "simulator", "courses", "balance"];
  const out: HomeStat[] = [];
  for (const id of order) {
    const { module, kind } = SOURCE[id];
    const status = today.modules[module];
    if (club.features.modules[module] && status?.kind === kind) out.push({ id, status });
    if (out.length === 3) break;
  }
  return out;
}

/** Bildeflisene under «Book og kjøp», i fast rekkefølge. «butikk» er «Bestill til hull 9». */
export const HOME_TILES = ["simulator", "golfbil", "protime", "ballmaskin", "kurs", "butikk"] as const;
export type HomeTile = (typeof HOME_TILES)[number];
export type HomeTileSlot = { module: HomeTile; wide: boolean };

const ALWAYS_WIDE: HomeTile[] = ["simulator", "butikk"];

/**
 * Rutenettet i to kolonner: simulator og «Bestill til hull 9» går over hele bredden, resten står i par.
 * Blir en flis stående alene i et par, går den over hele bredden. Moduler klubben ikke har, vises ikke.
 */
export function homeTiles(club: ClubConfig): HomeTileSlot[] {
  const slots: HomeTileSlot[] = HOME_TILES.filter((m) => club.features.modules[m]).map((m) => ({ module: m, wide: ALWAYS_WIDE.includes(m) }));
  let run: HomeTileSlot[] = [];
  const close = () => {
    if (run.length % 2 === 1) run[run.length - 1]!.wide = true;
    run = [];
  };
  for (const s of slots) {
    if (s.wide) close();
    else run.push(s);
  }
  close();
  return slots;
}
