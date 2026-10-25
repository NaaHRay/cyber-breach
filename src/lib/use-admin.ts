"use client";

import { useCallback, useEffect, useState } from "react";

const KEY = "cb-admin-pw";

// Admin password lives in sessionStorage: survives refresh, gone when the tab closes.
// undefined = not read yet (first client render), null = logged out.
export function useAdmin() {
  const [password, setPassword] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        setPassword(sessionStorage.getItem(KEY));
      } catch {
        setPassword(null);
      }
    });
  }, []);

  const call = useCallback(
    async <T,>(path: string, body?: unknown): Promise<{ data?: T; error?: string }> => {
      const res = await fetch(path, {
        method: body === undefined ? "GET" : "POST",
        headers: { "content-type": "application/json", "x-admin-password": password ?? "" },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
      }).catch(() => null);
      if (!res) return { error: "NETWORK ERROR" };
      const json = await res.json().catch(() => ({}));
      if (res.status === 401) {
        try {
          sessionStorage.removeItem(KEY);
        } catch {}
        setPassword(null);
      }
      return res.ok ? { data: json as T } : { error: json.error ?? `ERROR ${res.status}` };
    },
    [password],
  );

  const login = useCallback((pw: string) => {
    try {
      sessionStorage.setItem(KEY, pw);
    } catch {}
    setPassword(pw);
  }, []);

  return { password, login, call };
}
