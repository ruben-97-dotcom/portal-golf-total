"use client";
import { useCallback, useEffect, useState } from "react";
import type { Tournament } from "@/lib/domain/tournaments";
import { getServices } from "@/lib/services";

/** Turneringene klubbene har lagt ut. undefined til svaret er her, null når vi ikke fikk kontakt. */
export function useTournaments(): [readonly Tournament[] | null | undefined, () => void] {
  const [list, setList] = useState<readonly Tournament[] | null>();
  const [run, setRun] = useState(0);
  useEffect(() => {
    let on = true;
    getServices().portal.tournaments().then((l) => on && setList(l), () => on && setList((old) => old ?? null));
    return () => {
      on = false;
    };
  }, [run]);
  return [list, useCallback(() => setRun((n) => n + 1), [])];
}
