"use client";

import { useCallback, useEffect, useState } from "react";
import type { Team } from "./team";

// The device's claim on its team number. Holding it is what "joined" means.
const KEY = "cb-team-token";

export const readToken = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const writeToken = (token: string | null) => {
  try {
    if (token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
  } catch {}
};

type JoinBody =
  | { number: string }
  | { number: string; members: string[]; name?: string }
  | { token: string }
  | { token: string; leave: true };

export async function joinRequest(body: JoinBody): Promise<{ team?: Team; token?: string; error?: string }> {
  const res = await fetch("/api/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!res) return { error: "NETWORK ERROR" };
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { error: data.error ?? "NETWORK ERROR" };
}

// The joined team for this device. "loading" while a stored claim is re-checked after a refresh.
// Re-checked every 15 s so admin edits (renames, moved members, released numbers) reach the screen.
export function useTeam() {
  const [team, setTeam] = useState<Team | null | "loading">("loading");
  const [token, setToken] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    queueMicrotask(() => setToken(readToken()));
  }, []);

  useEffect(() => {
    if (token === undefined) return;
    if (!token) {
      queueMicrotask(() => setTeam(null));
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let alive = true;
    const check = () =>
      joinRequest({ token }).then((r) => {
        if (!alive) return;
        if (r.team) {
          setTeam(r.team);
          timer = setTimeout(check, 15_000);
        } else if (r.error === "NOT JOINED") {
          writeToken(null); // admin released the number
          setTeam(null);
        } else timer = setTimeout(check, 2000); // network blip: keep the session, try again
      });
    check();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [token]);

  const joined = useCallback((t: Team, newToken: string) => {
    writeToken(newToken);
    setTeam(t);
    setToken(newToken);
  }, []);

  // Give the number back so the right team can use it. Returns an error string if the server refused.
  const leave = useCallback(async () => {
    if (token) {
      const r = await joinRequest({ token, leave: true });
      if (r.error && r.error !== "NOT JOINED") return r.error;
    }
    writeToken(null);
    setTeam(null);
    setToken(null);
    return null;
  }, [token]);

  return { team, joined, leave };
}
