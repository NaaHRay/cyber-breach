"use client";

import { useCallback, useEffect, useState } from "react";
import type { GameState } from "./game";
import { browserSupabase } from "./supabase-browser";

export type Link = "connecting" | "live" | "offline" | "unconfigured";

// Live game_state row. Refetches on every (re)subscribe so a dropped socket never leaves a screen stale.
export function useGameState() {
  const [state, setRaw] = useState<GameState | null>(null);
  const [link, setLink] = useState<Link>(() => (browserSupabase() ? "connecting" : "unconfigured"));
  // Realtime, the 5 s poll and the admin's own writes can arrive out of order: keep the newest.
  const setState = useCallback(
    (next: GameState) =>
      setRaw((prev) => (!prev || Date.parse(next.updated_at) >= Date.parse(prev.updated_at) ? next : prev)),
    [],
  );

  useEffect(() => {
    const db = browserSupabase();
    if (!db) return;
    const load = () =>
      db
        .from("game_state")
        .select("*")
        .eq("id", 1)
        .single<GameState>()
        .then(({ data }) => data && setState(data));

    const channel = db
      .channel("game-state")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "game_state" }, (p) =>
        setState(p.new as GameState),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setLink("live");
          load();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setLink("offline");
        }
      });

    // Safety net for a dropped realtime event: a stray miss self-corrects within 5 s.
    // ponytail: ~10 req/s at 47 screens; raise the interval if the Supabase plan complains.
    const poll = setInterval(load, 5000);

    return () => {
      clearInterval(poll);
      db.removeChannel(channel);
    };
  }, [setState]);

  // The admin applies its own write's result straight away instead of waiting for the realtime echo,
  // so a quick second NEXT never acts on the previous page.
  return { state, link, apply: setState };
}

// Server-corrected clock, ticking 4x a second. ponytail: one round-trip offset; resample if lab clocks drift mid-event.
export function useServerNow() {
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState<number | null>(null); // null until the first client tick

  useEffect(() => {
    const t0 = Date.now();
    fetch("/api/time", { cache: "no-store" })
      .then((r) => r.json())
      .then(({ now: server }: { now: number }) => setOffset(server - (t0 + Date.now()) / 2))
      .catch(() => {});
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  return now === null ? null : now + offset;
}
