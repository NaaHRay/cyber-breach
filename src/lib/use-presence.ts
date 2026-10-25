"use client";

import { useEffect, useState } from "react";
import { browserSupabase } from "./supabase-browser";

const CHANNEL = "cb-presence";
export type Online = { number: number; page: string };

// Participant side: while joined, announce "team N is here, looking at page P".
export function useReportPresence(number: number | null, page: string | null) {
  useEffect(() => {
    const db = browserSupabase();
    if (!db || number === null || page === null) return;
    const channel = db.channel(CHANNEL, { config: { presence: { key: `team-${number}` } } });
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") channel.track({ number, page } satisfies Online);
    });
    return () => {
      db.removeChannel(channel);
    };
  }, [number, page]);
}

// Admin side: who is connected right now, keyed by team number (a team on two tabs counts once).
export function useOnline() {
  const [online, setOnline] = useState<Map<number, Online>>(new Map());
  useEffect(() => {
    const db = browserSupabase();
    if (!db) return;
    const channel = db.channel(CHANNEL);
    channel
      .on("presence", { event: "sync" }, () => {
        const next = new Map<number, Online>();
        for (const metas of Object.values(channel.presenceState<Online>())) {
          for (const m of metas) if (typeof m.number === "number") next.set(m.number, { number: m.number, page: m.page });
        }
        setOnline(next);
      })
      .subscribe();
    return () => {
      db.removeChannel(channel);
    };
  }, []);
  return online;
}
