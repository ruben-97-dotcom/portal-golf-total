/**
 * Svingen til en tourspiller, satt ut fra stillingene P1–P10 som proer lærer bort. Sekunder regnet fra treffet, så tempoet er 3:1.
 * Vinkler i grader. Kroppen: minus er vridd bort fra målet, pluss er mot målet.
 */
export const TEMPO = { back: 0.8, down: 0.26, through: 0.7 } as const;

/**
 * Tid, hofter: vridning, flytting mot venstre fot (1 = over foten), hvor mye av bøyen som er igjen, høyde (av beinlengden);
 * bryst: vridning rundt ryggraden, bøy igjen, lent bort fra målet; hode: vridning, bøy; hælen bak: 0 nede, 1 på tå.
 */
export const BODY: readonly (readonly number[])[] = [
  [-1.06, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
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
  [-1.06, 0], [-0.86, 26], [-0.66, 90], [-0.5, 170], [-0.36, 230], [-0.26, 255], [-0.17, 246], [-0.1, 196], [-0.045, 96], [0, 0],
  [0.05, -78], [0.13, -160], [0.26, -232], [0.45, -278], [0.7, -288],
];
/** Tid, og venstre arm fram til treffet: vinkelen (0 = rett ned, 90 = vannrett) og hvor bratt planet dens er. */
export const ARM: readonly (readonly number[])[] = [
  [-1.06, 14, 72], [-0.66, 48, 66], [-0.5, 90, 56], [-0.36, 134, 50], [-0.26, 153, 48], [-0.17, 128, 49], [-0.1, 80, 52], [-0.045, 35, 63], [0, 12, 72],
];
/** Tid, og hendene etter treffet, sett fra brystet i armlengder: fram, opp og mot venstre. */
export const RELEASE: readonly (readonly number[])[] = [
  [0, 0.5, -0.8, 0.05], [0.05, 0.76, -0.76, 0.18], [0.13, 1.04, -0.26, 0.24], [0.26, 0.48, 0.52, 0.28], [0.45, 0.14, 0.5, 0.32], [0.7, 0.1, 0.42, 0.34],
];
/** Køllens vinkel, og hvor mye underarmene har rullet, så slagflaten er rett ved ballen og venstre håndledd er flatt på toppen. */
export const ROLL: readonly (readonly number[])[] = [
  [-300, -95], [-278, -100], [-232, -110], [-160, -104], [-78, -58], [-30, -20], [0, 0], [20, 5], [45, 22], [90, 56], [140, 78], [200, 86], [262, 84], [300, 80],
];
