import { nb, type Dictionary } from "./nb";

export type { Dictionary } from "./nb";
export type Locale = "nb";

const dictionaries: Record<Locale, Dictionary> = { nb };

export function getDictionary(locale: Locale = "nb"): Dictionary {
  return dictionaries[locale];
}

/** Fyller inn {navn} i en tekst. Ukjente plassholdere står urørt. */
export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in values ? String(values[key]) : whole));
}
