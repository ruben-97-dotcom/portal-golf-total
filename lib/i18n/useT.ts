"use client";
import { getDictionary, type Dictionary } from "./index";

/** Tekstene for gjeldende språk. Bare norsk bokmål i dag. */
export function useT(): Dictionary {
  return getDictionary("nb");
}
