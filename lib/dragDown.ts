/** Dras toppen av et ark minst så langt ned (eller raskt nok), lukkes det. Ellers går det opp igjen. Likt i SafeGolf (lib/ark.ts der). */
export const CLOSE_PX = 110;
/** Piksler per millisekund. */
export const CLOSE_SPEED = 0.55;

export function dragCloses(dy: number, speed: number): boolean {
  return dy >= CLOSE_PX || (dy > 24 && speed >= CLOSE_SPEED);
}
