"use client";

import { useState, type FormEvent } from "react";
import { Barber } from "@/components/Barber";
import { MAX_MEMBERS, MAX_TEAM_NAME, type Team } from "@/lib/team";
import { joinRequest } from "@/lib/use-team";
import styles from "./Join.module.css";

// Paper mode, one centred card: team number -> NEXT -> team name + members -> JOIN.
export function Join({ onJoined }: { onJoined: (t: Team, token: string) => void }) {
  const [number, setNumber] = useState("");
  const [found, setFound] = useState<Team | null>(null);
  const [name, setName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function next(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await joinRequest({ number });
    setBusy(false);
    const t = r.team;
    if (!t) return setError(r.error ?? "TEAM NOT FOUND");
    setFound(t);
    setName(t.nameSet ? t.name : "");
    setMembers(Array.from({ length: MAX_MEMBERS }, (_, i) => t.members[i] ?? ""));
  }

  async function join(e: FormEvent) {
    e.preventDefault();
    if (!found) return;
    setBusy(true);
    setError(null);
    const r = await joinRequest({ number: String(found.number), members, ...(found.nameSet ? {} : { name }) });
    setBusy(false);
    if (!r.team || !r.token) return setError(r.error ?? "TRY AGAIN");
    onJoined(r.team, r.token);
  }

  const back = () => {
    setFound(null);
    setError(null);
  };

  return (
    <div className={`paper ${styles.wrap}`}>
      {!found ? (
        <form className={styles.card} onSubmit={next} noValidate>
          <h1 className="heading">JOIN YOUR TEAM</h1>
          <label className={styles.field}>
            <span className="label">TEAM NUMBER</span>
            <input
              className={`input ${styles.number}`}
              value={number}
              onChange={(e) => {
                setNumber(e.target.value.replace(/\D/g, "").slice(0, 4));
                setError(null);
              }}
              inputMode="numeric"
              placeholder="00"
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? "join-error" : undefined}
              autoFocus
            />
          </label>
          {error && (
            <p id="join-error" className={`state-wrong ${styles.error}`} role="alert">
              {error}
            </p>
          )}
          <button className="btn" disabled={busy || !number}>
            {busy ? "CHECKING…" : "NEXT"}
          </button>
        </form>
      ) : (
        <form className={styles.card} onSubmit={join} noValidate>
          <p className="label">TEAM {found.number}</p>
          {found.nameSet ? (
            <Barber as="h1" size={44}>
              {found.name}
            </Barber>
          ) : (
            <label className={styles.field}>
              <span className="label">TEAM NAME · SHOWN ON THE LEADERBOARD</span>
              <input
                className={`input ${styles.teamName}`}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                maxLength={MAX_TEAM_NAME}
                placeholder="TYPE A NAME"
                autoComplete="off"
                autoFocus
              />
              <span className="label">
                {name.trim().length}/{MAX_TEAM_NAME} · CAN&apos;T BE CHANGED LATER
              </span>
            </label>
          )}
          <fieldset className={styles.members}>
            <legend className="label">MEMBERS (1–3) · FIX ANY TYPO</legend>
            {members.map((m, i) => (
              <input
                key={i}
                className="input"
                value={m}
                maxLength={40}
                onChange={(e) => setMembers(members.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder={i === 0 ? "MEMBER 1" : `MEMBER ${i + 1} (OPTIONAL)`}
                aria-label={`Member ${i + 1}`}
              />
            ))}
          </fieldset>
          {error && (
            <p className={`state-wrong ${styles.error}`} role="alert">
              {error}
            </p>
          )}
          <button
            className="btn"
            disabled={busy || !members.some((m) => m.trim()) || (!found.nameSet && !name.trim())}
          >
            {busy ? "JOINING…" : "JOIN"}
          </button>
          <button type="button" className={styles.back} onClick={back}>
            ← WRONG NUMBER?
          </button>
        </form>
      )}
    </div>
  );
}
