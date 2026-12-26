/** Hvor bildet i 3D må ligge for at det viktige synes mellom linja øverst og panelet nederst. Rene tall, i piksler. */
export interface Free {
  top: number;
  bottom: number;
  width: number;
}
export interface Box {
  top: number;
  bottom: number;
  /** Det punktet som er lengst fra midten, til siden. */
  side: number;
}

/**
 * Hvor mye bildet skal løftes, så nær `wish` som mulig. null når det ikke får plass: da må kameraet lenger unna.
 * `sides` er false når kameraet ser dit man sikter, for da kan flagget være utenfor.
 */
export function liftFor(box: Box, free: Free, wish: number, sides: boolean): number | null {
  const least = box.bottom - free.bottom;
  const most = box.top - free.top;
  if (least > most || (sides && box.side > free.width / 2)) return null;
  return Math.min(Math.max(wish, least), most);
}
