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
const KEY = "clubkey.aitrener";
const read = (): SavedAnalysis[] => {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? (list as SavedAnalysis[]) : [];
  } catch {
    return [];
  }
};

export function useAiHistory() {
  const [list, setList] = useState<SavedAnalysis[]>([]);
  useEffect(() => setList(read()), []);
  const write = useCallback((next: SavedAnalysis[]) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Uten lagring vises rådene bare nå.
    }
    setList(next);
  }, []);
  const save = useCallback((a: SavedAnalysis) => write([a, ...read().filter((x) => x.id !== a.id)].slice(0, 10)), [write]);
  const remove = useCallback((id: string) => write(read().filter((x) => x.id !== id)), [write]);
  return { list, save, remove };
}
