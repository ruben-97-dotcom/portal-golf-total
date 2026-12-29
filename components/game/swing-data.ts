import type { ClubId } from "@/lib/domain/course/shot";

/**
 * Svingen til en tourspiller, satt ut fra stillingene P1–P10 som proer lærer bort. Sekunder regnet fra treffet, så tempoet er 3:1.
 * Hva som er annerledes for hver kølle, står i STYLE nederst. Vinkler i grader. Kroppen: minus er vridd bort fra målet, pluss er mot målet.
 */
export const TEMPO = { back: 0.8, down: 0.26, through: 0.7 } as const;

/**
 * Tid, hofter: vridning, flytting mot venstre fot (1 = over foten), hvor mye av bøyen som er igjen, høyde (av beinlengden);
 * bryst: vridning rundt ryggraden, bøy igjen, lent bort fra målet; hode: vridning, bøy; hælen bak: 0 nede, 1 på tå.
 */
export const BODY: readonly (readonly number[])[] = [
  [-1.06, 0, 0, 1, 0, 5, 1, 0, 0, 1, 0],
  [-0.66, -13, -0.1, 1, 0, -36, 1, 0, -4, 1, 0],
  [-0.5, -30, -0.13, 1, 0, -66, 1, 0, -9, 1, 0],
  [-0.34, -42, -0.08, 0.97, 0, -86, 1, 0, -13, 1, 0],
  [-0.26, -43, 0, 0.97, -0.005, -92, 1, 0, -14, 1, 0],
  [-0.17, -26, 0.17, 1, -0.02, -80, 1.02, 3, -14, 1, 0],
  [-0.1, -2, 0.32, 0.98, -0.018, -52, 1.02, 7, -13, 1, 0.05],
  [-0.045, 20, 0.4, 0.88, -0.014, -14, 1.02, 9, -12, 1, 0.14],
  [0, 38, 0.46, 0.76, -0.008, 20, 1, 10, -10, 1, 0.24],
  [0.05, 54, 0.55, 0.62, 0.004, 48, 0.9, 14, -4, 1, 0.38],
  [0.13, 72, 0.68, 0.42, 0.014, 80, 0.6, 15, 26, 0.8, 0.62],
  [0.26, 88, 0.78, 0.2, 0.014, 104, 0.24, 8, 62, 0.4, 0.86],
  [0.45, 96, 0.82, 0.08, 0.012, 114, 0.04, 3, 82, 0.12, 1],
  [0.7, 98, 0.84, 0.05, 0.01, 116, 0, 2, 86, 0.06, 1],
];
/** Tid, og køllens vinkel: 0 ved ballen, 90 vannrett bak, 180 rett opp, 270 vannrett over skulderen. Minus etter treffet. */
export const CLUB_ANGLE: readonly (readonly number[])[] = [
  [-1.06, 0], [-0.86, 26], [-0.66, 90], [-0.5, 170], [-0.36, 230], [-0.26, 255], [-0.17, 252], [-0.1, 178], [-0.045, 80], [0, 0],
  [0.05, -78], [0.13, -160], [0.26, -232], [0.45, -278], [0.7, -288],
];
/** Tid, og venstre arm fram til treffet: vinkelen (0 = rett ned, 90 = vannrett) og hvor bratt planet dens er. */
export const ARM: readonly (readonly number[])[] = [
  [-1.06, 14, 72], [-0.66, 50, 66], [-0.5, 94, 60], [-0.36, 140, 55], [-0.26, 158, 54], [-0.17, 130, 49], [-0.1, 88, 61], [-0.045, 33, 70], [0, 12, 72],
];
/** Tid, og hendene etter treffet, sett fra brystet i armlengder: fram, opp og mot venstre. */
export const RELEASE: readonly (readonly number[])[] = [
  [0, 0.5, -0.8, 0.05], [0.05, 0.84, -0.78, 0.06], [0.13, 1.12, -0.42, 0.01], [0.26, 1.02, 0.32, 0.12], [0.45, 0.3, 0.58, 0.46], [0.7, 0.22, 0.55, 0.46],
];
/** Tid, hvor langt håndbaken på venstre hånd er bøyd bakover (minus er innover), og den største vinkelen mellom underarmen og skaftet. */
export const WRIST: readonly (readonly number[])[] = [
  [-1.06, 12, 90], [-0.66, 8, 90], [-0.36, 2, 90], [-0.26, 0, 91], [-0.17, 0, 84], [-0.1, -8, 74], [-0.045, -4, 45], [0, -4, 34],
  [0.05, 6, 24], [0.13, 18, 60], [0.26, 20, 70], [0.45, 30, 85], [0.7, 28, 85],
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
 * Hva som skiller svingene. Stillingene over er for et kort jern med alle tallene lik 1.
 * Driveren svinges flatt og langt og treffer ballen på vei opp. En wedge svinges bratt og kort, med vekten på venstre fot, og treffer på vei ned.
 */
export interface Style {
  /** Hvor mye hoftene og skuldrene vris, og hvor langt armene og køllen går på toppen. */
  hips: number;
  chest: number;
  arms: number;
  club: number;
  /** Hvor mange grader brattere (pluss) eller flatere (minus) armene svinger. */
  steep: number;
  /** Vekten på venstre fot ved ballen, og hvor langt hoftene glir mot målet. */
  press: number;
  slide: number;
  /** Hvor mye ryggen lenes bort fra målet i treffet. */
  behind: number;
  /** Grader køllen treffer mer oppover (pluss) eller nedover (minus) enn av seg selv. */
  attack: number;
  /** Hvor langt avslutningen går. */
  finish: number;
  /** Hvor åpne hoftene er i treffet. */
  open: number;
}
const STYLE: Record<SwingClub, Style> = {
  driver: { hips: 1.12, chest: 1.06, arms: 1.05, club: 1.07, steep: -7, press: 0.28, slide: 1.05, behind: 1.25, attack: 2, finish: 1, open: 1 },
  wood: { hips: 1.06, chest: 1.04, arms: 1.02, club: 1.03, steep: -4, press: 0.28, slide: 1.08, behind: 1.15, attack: -1, finish: 1, open: 1 },
  long: { hips: 1, chest: 1, arms: 1, club: 1, steep: -1, press: 0.22, slide: 1, behind: 1, attack: 0, finish: 1, open: 1 },
  short: { hips: 0.93, chest: 0.96, arms: 0.95, club: 0.95, steep: 2, press: 0.28, slide: 0.95, behind: 0.8, attack: 0, finish: 0.85, open: 1 },
  wedge: { hips: 0.74, chest: 0.85, arms: 0.72, club: 0.8, steep: 6, press: 0.42, slide: 0.75, behind: 0.3, attack: 0, finish: 0.36, open: 1 },
};

/** To måter å svinge på, som to av de beste i verden. */
export type Player = "man" | "woman";
/** Det som er særpreget, ganget med (eller lagt til, for `steep`) stilen til køllen. */
const PLAYER: Record<Player, Style> = {
  // Full skuldervridning, flat og stille på toppen, og hoftene langt åpne med hendene foran i treffet.
  man: { hips: 1, chest: 1.015, arms: 1, club: 1, steep: -2, press: 1, slide: 0.95, behind: 1, attack: 1, finish: 1, open: 1.12 },
  // Hendene høyt og dypt på toppen, hoftene tydelig mot målet først i nedsvingen, og en lang og høy avslutning.
  woman: { hips: 1.06, chest: 1, arms: 1.05, club: 0.98, steep: 4, press: 1, slide: 1.2, behind: 1.05, attack: 1, finish: 1.15, open: 1 },
};
export function styleOf(club: SwingClub, player: Player): Style {
  const [a, b] = [STYLE[club], PLAYER[player]];
  const times = Object.fromEntries((Object.keys(a) as (keyof Style)[]).map((k) => [k, a[k] * b[k]])) as unknown as Style;
  return { ...times, steep: a.steep + b.steep, finish: Math.min(times.finish, 1) };
}
