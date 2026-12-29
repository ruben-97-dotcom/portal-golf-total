import type { ClubId } from "@/lib/domain/course/shot";

/**
 * Svingen til en tourspiller, satt ut fra stillingene P1–P10 som proer lærer bort og opptak av en ekte sving (se KILDER.md). Sekunder regnet fra treffet, så tempoet er 3:1.
 * Hva som er annerledes for hver kølle, står i STYLE nederst. Vinkler i grader. Kroppen: minus er vridd bort fra målet, pluss er mot målet.
 */
export const TEMPO = { back: 0.8, down: 0.26, through: 0.7 } as const;

/**
 * Tid, hofter: vridning, flytting mot venstre fot (1 = over foten), hvor mye av bøyen som er igjen, høyde (av beinlengden);
 * bryst: vridning rundt ryggraden, bøy igjen, lent bort fra målet; hode: vridning, bøy; hælen bak: 0 nede, 1 på tå.
 */
export const BODY: readonly (readonly number[])[] = [
  [-1.06, 0, 0, 1, 0, 3, 1, 0, 0, 1, 0],
  [-0.84, -9, -0.08, 1, 0, -20, 1, 0, -2, 1, 0],
  [-0.68, -20, -0.15, 1, 0, -44, 1, 0, -5, 1, 0],
  [-0.52, -34, -0.18, 1, -0.004, -70, 1, 0, -9, 1, 0],
  [-0.38, -43, -0.15, 1, -0.01, -88, 1, 0, -12, 1, 0],
  [-0.26, -46, -0.06, 1, -0.018, -96, 1, 0, -13, 1, 0],
  [-0.18, -32, 0.13, 1, -0.024, -84, 1.03, 2, -13, 1, 0],
  [-0.11, -8, 0.29, 0.98, -0.028, -58, 1.04, 5, -12, 1, 0.02],
  [-0.05, 18, 0.38, 0.9, -0.022, -18, 1.03, 8, -11, 1, 0.09],
  [0, 38, 0.44, 0.8, -0.008, 17, 1, 11, -9, 1, 0.18],
  [0.05, 55, 0.54, 0.68, 0.008, 48, 0.94, 15, -4, 1, 0.3],
  [0.12, 76, 0.7, 0.44, 0.018, 82, 0.76, 20, 14, 0.9, 0.55],
  [0.21, 95, 0.88, 0.16, 0.02, 110, 0.42, 22, 50, 0.5, 0.85],
  [0.32, 107, 1, 0, 0.026, 134, 0.14, 17, 80, 0.05, 1],
  [0.45, 113, 1.05, 0, 0.03, 149, 0.02, 12, 92, -0.12, 1],
  [0.7, 110, 1.04, 0, 0.03, 141, 0.02, 9, 92, -0.08, 1],
];
/** Tid, og køllens vinkel: 0 ved ballen, 90 vannrett bak, 180 rett opp, 270 vannrett over skulderen. Minus etter treffet. */
export const CLUB_ANGLE: readonly (readonly number[])[] = [
  [-1.06, 0], [-0.86, 26], [-0.66, 90], [-0.5, 170], [-0.36, 234], [-0.26, 262], [-0.17, 256], [-0.1, 178], [-0.045, 80], [0, 0],
  [0.05, -80], [0.13, -174], [0.23, -239], [0.33, -281], [0.45, -330], [0.7, -322],
];
/**
 * Tid, og hendene sett fra midt mellom skuldrene, i armlengder: mot ballen, opp og bort fra målet. Sett bakfra går hendene nesten i en
 * rett linje, tett på kroppen, fra ballen til over høyre skulder og ned igjen. Banen er lest av fra opptak av en ekte sving (se KILDER.md).
 */
export const HANDS: readonly (readonly number[])[] = [
  [-1.06, 0.14, -0.92, -0.05], [-0.88, 0.17, -0.88, 0.16], [-0.72, 0.12, -0.72, 0.47], [-0.55, -0.02, -0.28, 0.78], [-0.42, -0.19, 0.2, 0.7], [-0.26, -0.33, 0.585, 0.35],
  [-0.195, -0.28, 0.42, 0.56], [-0.13, -0.15, 0.1, 0.78], [-0.08, 0.03, -0.36, 0.74], [-0.04, 0.15, -0.74, 0.38], [0, 0.16, -0.9, -0.12],
  [0.05, 0.11, -0.78, -0.55], [0.1, -0.08, -0.41, -0.84], [0.16, -0.19, 0, -0.93], [0.23, -0.28, 0.37, -0.78], [0.33, -0.43, 0.64, -0.25], [0.45, -0.49, 0.55, 0.14], [0.7, -0.45, 0.45, 0.12],
];
/** Tid, hvor langt håndbaken på venstre hånd er bøyd bakover (minus er innover), og den største vinkelen mellom underarmen og skaftet. */
export const WRIST: readonly (readonly number[])[] = [
  [-1.06, 12, 90], [-0.66, 8, 90], [-0.36, 2, 93], [-0.26, 0, 96], [-0.17, 0, 84], [-0.1, -8, 74], [-0.045, -4, 45], [0, -4, 34],
  [0.05, 6, 26], [0.13, 19, 72], [0.23, 18, 71], [0.33, 22, 84], [0.45, 18, 90], [0.7, 21, 90],
];
/** Køllens vinkel, og hvor mye underarmene har rullet, så slagflaten er rett ved ballen og venstre håndledd er flatt på toppen. */
export const ROLL: readonly (readonly number[])[] = [
  [-300, -95], [-278, -100], [-232, -110], [-160, -104], [-78, -58], [-30, -20], [0, 0], [20, 5], [45, 22], [90, 56], [140, 78], [200, 86], [262, 84], [300, 80],
];

/** Køllene som svinges hver for seg. Hybriden svinges som en trekølle. */
export type SwingClub = "driver" | "wood" | "long" | "short" | "wedge";
const SWINGS: Record<ClubId, SwingClub> = { D: "driver", "3W": "wood", "5W": "wood", "4H": "wood", "5i": "long", "6i": "long", "7i": "short", "8i": "short", "9i": "short", PW: "wedge", "52": "wedge", "56": "wedge" };
export const swingClub = (id: ClubId): SwingClub => SWINGS[id];

/**
 * Hva som skiller svingene. Stillingene over er for en full driver.
 * Driveren svinges flatt og langt og treffer ballen på vei opp. En wedge svinges bratt og kort, med vekten på venstre fot, og treffer på vei ned.
 */
export interface Style {
  /** Hvor langt baksvingen går, og hvor langt avslutningen går. */
  full: number;
  finish: number;
  /** Hvor mange grader brattere (pluss) eller flatere (minus) armene svinger. */
  steep: number;
  /** Vekten på venstre fot ved ballen, og hvor langt hoftene glir mot målet. */
  press: number;
  slide: number;
  /** Hvor mye ryggen lenes bort fra målet i treffet. */
  behind: number;
  /** Grader køllen treffer mer oppover (pluss) eller nedover (minus) enn av seg selv. */
  attack: number;
  /** Hvor mye hoftene vris bak, og hvor åpne de er i treffet. */
  hips: number;
  open: number;
}
const STYLE: Record<SwingClub, Style> = {
  driver: { full: 1, finish: 1, steep: -3, press: 0.02, slide: 1, behind: 1.25, attack: 2, hips: 1, open: 1 },
  wood: { full: 0.96, finish: 1, steep: -1, press: 0.06, slide: 1, behind: 1.1, attack: -0.4, hips: 1, open: 1 },
  long: { full: 0.93, finish: 1, steep: 1, press: 0.1, slide: 1, behind: 1, attack: -0.6, hips: 1, open: 1 },
  short: { full: 0.9, finish: 0.95, steep: 3, press: 0.16, slide: 0.95, behind: 0.8, attack: -0.6, hips: 0.96, open: 1 },
  wedge: { full: 0.74, finish: 0.46, steep: 5, press: 0.3, slide: 0.75, behind: 0.35, attack: 0, hips: 0.85, open: 1 },
};

/** To måter å svinge på, som to av de beste i verden. */
export type Player = "man" | "woman";
/** Det som er særpreget, ganget med (eller lagt til, for `steep`) stilen til køllen. */
const PLAYER: Record<Player, Style> = {
  // Stille og nøytral på toppen, og hoftene langt åpne med hendene foran i treffet.
  man: { full: 1, finish: 1, steep: 0, press: 1, slide: 1, behind: 1, attack: 1, hips: 1, open: 1.08 },
  // Hendene litt høyere, hoftene mer mot målet først i nedsvingen, og en lang avslutning.
  woman: { full: 1, finish: 1.1, steep: 3, press: 1, slide: 1.06, behind: 1.05, attack: 1, hips: 1.05, open: 1 },
};
export function styleOf(club: SwingClub, player: Player): Style {
  const [a, b] = [STYLE[club], PLAYER[player]];
  const times = Object.fromEntries((Object.keys(a) as (keyof Style)[]).map((k) => [k, a[k] * b[k]])) as unknown as Style;
  return { ...times, steep: a.steep + b.steep, finish: Math.min(times.finish, 1) };
}
