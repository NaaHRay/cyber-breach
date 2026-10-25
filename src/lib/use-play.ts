"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readToken } from "./use-team";

// A round's server-held state for this team (POST { token, ...extra } to `url`). Polled every 5 s and
// refetched when `dep` changes. Responses that started before a newer one already landed are dropped,
// so a slow poll can't undo a fresh submit.
export function usePlay<Data>(url: string, dep: unknown) {
  const [data, setData] = useState<Data | null>(null);
  const seq = useRef({ sent: 0, applied: 0 });

  const send = useCallback(
    async (extra?: object): Promise<{ error?: string; correct?: boolean }> => {
      const token = readToken();
      if (!token) return { error: "NOT JOINED" };
      const id = ++seq.current.sent;
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, ...extra }),
      }).catch(() => null);
      if (!res) return { error: "NETWORK ERROR · TRY AGAIN" };
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return { error: (body.error as string) ?? "NETWORK ERROR · TRY AGAIN" };
      if (id > seq.current.applied) {
        seq.current.applied = id;
        setData(body as Data);
      }
      return { correct: body.correct as boolean | undefined };
    },
    [url],
  );

  useEffect(() => {
    queueMicrotask(send);
    const id = setInterval(send, 5000);
    return () => clearInterval(id);
  }, [send, dep]);

  return { data, send };
}
