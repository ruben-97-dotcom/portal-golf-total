import type { Metadata } from "next";

/**
 * Når siden ligger på hjemskjermen til telefonen. Alltid gjennomsiktig felt bak klokka, så bilder og kart går helt opp.
 * Next slår ikke sammen `appleWebApp` fra layout til layout: en side som bare setter navnet, får hvitt felt øverst. Bruk derfor alltid denne.
 */
export const homeScreen = (title: string): Metadata["appleWebApp"] => ({ capable: true, title, statusBarStyle: "black-translucent" });
