"use client";

import { useEffect, useState } from "react";
import type { FinalRow } from "@/app/api/board/route";

export type BoardData = { board: FinalRow[]; feed: { t: number; text: string }[]; solution: string[] | null };

// Public ranking for the projector and Results. Polled every 5 s and refetched when `dep` changes.
export function useBoard(dep: unknown) {
  const [data, setData] = useState<BoardData | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/board", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && setData(d))
        .catch(() => {});
    load();
    const id = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [dep]);
  return data;
}
