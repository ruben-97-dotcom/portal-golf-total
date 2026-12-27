/**
 * På en PC vises appen på en telefon midt på skjermen (PhoneOnDesktop), så den ser ut som på mobilen.
 * Regelen står ett sted: skriptet i <head> (før første maling) og komponenten bruker den samme.
 * - Bare på skjermer med mus og plass (ikke telefon, ikke nettbrett med finger).
 * - Ikke inne i en ramme (appen i telefonen, /demo), ikke i Capacitor-appen, ikke på /demo, /api, /store og /innsjekk (skjermene i klubben).
 */
export const PHONE_FRAME_QUERY = "(min-width: 700px) and (hover: hover) and (pointer: fine)";
export const PHONE_FRAME_ATTR = "phoneFrame";

/** Sider som aldri skal i telefonen. */
export function framesPath(pathname: string): boolean {
  return !/^\/(demo|api|store|innsjekk)(\/|$)/.test(pathname);
}

/** Kjøres i <head> før første maling, så siden ikke blinker i full bredde før telefonen kommer. */
export const phoneFrameScript = `try{if(window.self===window.top&&!window.Capacitor&&!/^\\/(demo|api|store|innsjekk)(\\/|$)/.test(location.pathname)&&matchMedia(${JSON.stringify(
  PHONE_FRAME_QUERY,
)}).matches)document.documentElement.dataset.${PHONE_FRAME_ATTR}=""}catch(e){}`;

/** Siden ligger bak telefonen på en PC og erstattes straks av den. Engangskoder i adressen skal ikke brukes her. */
export function behindPhone(): boolean {
  return window.self === window.top && PHONE_FRAME_ATTR in document.documentElement.dataset;
}
