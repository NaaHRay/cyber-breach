"use client";

import { useState } from "react";
import { Barber } from "@/components/Barber";
import type { Team } from "@/lib/team";

// Shown after joining. "Wrong team?" gives the number back (and undoes the name typed) after a confirm.
export function Joined({ team, onLeave }: { team: Team; onLeave: () => Promise<string | null> }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <section style={{ display: "grid", gap: 16, justifyItems: "start" }}>
      <p className="state-solved" style={{ padding: "4px 16px" }}>
        ✓ YOU&apos;RE IN · TEAM {team.number}
      </p>
      <Barber as="h1" size={44}>
        {team.name}
      </Barber>
      <ul style={{ listStyle: "none" }}>
        {team.members.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      <p className="label">WAITING FOR THE HOST</p>

      {!confirming ? (
        <button className="btn" onClick={() => setConfirming(true)}>
          WRONG TEAM? GO BACK
        </button>
      ) : (
        <div className="state-wrong" role="alertdialog" aria-label="Leave team" style={{ display: "grid", gap: 12, padding: 16 }}>
          <p>LEAVE TEAM {team.number}? THE NUMBER IS FREED FOR THE RIGHT TEAM AND THE NAME YOU TYPED IS CLEARED.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const e = await onLeave();
                setBusy(false);
                if (e) setError(e);
              }}
            >
              {busy ? "LEAVING…" : "YES, GO BACK"}
            </button>
            <button className="btn" disabled={busy} onClick={() => setConfirming(false)}>
              STAY
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
      )}
    </section>
  );
}
