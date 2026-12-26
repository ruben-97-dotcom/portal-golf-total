"use client";
import { useCallback, useEffect, useState } from "react";
import type { Analysis, Shot } from "@/lib/domain/aiTrainer";

/** Rådene fra AI-treneren ligger bare på denne telefonen, uten bildene. De ti siste. */
export interface SavedAnalysis {
  id: string;
  at: number;
  shot: Shot;
  result: Extract<Analysis, { ok: true }>;
}
const KEY = (slug: string) => `clubkey.aitrener.${slug}`;
const read = (slug: string): SavedAnalysis[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY(slug)) ?? "[]");
    return Array.isArray(list) ? (list as SavedAnalysis[]) : [];
  } catch {
    return [];
  }
};

export function useAiHistory(slug: string) {
  const [list, setList] = useState<SavedAnalysis[]>([]);
  useEffect(() => setList(read(slug)), [slug]);
  const write = useCallback((next: SavedAnalysis[]) => {
    try {
      localStorage.setItem(KEY(slug), JSON.stringify(next));
    } catch {
      // Uten lagring vises rådene bare nå.
    }
    setList(next);
  }, [slug]);
  const save = useCallback((a: SavedAnalysis) => write([a, ...read(slug).filter((x) => x.id !== a.id)].slice(0, 10)), [slug, write]);
  const remove = useCallback((id: string) => write(read(slug).filter((x) => x.id !== id)), [slug, write]);
  return { list, save, remove };
}
