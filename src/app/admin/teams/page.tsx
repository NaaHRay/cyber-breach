"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminTeam } from "@/app/api/admin/teams/route";
import { AdminLogin } from "@/components/AdminLogin";
import { MAX_MEMBERS, MAX_TEAM_NAME } from "@/lib/team";
import { useAdmin } from "@/lib/use-admin";
import styles from "./teams.module.css";

// Team manager: add walk-in teams, fix rosters, move people between teams.
export default function TeamsAdmin() {
  const { password, login, call } = useAdmin();
  const [teams, setTeams] = useState<AdminTeam[] | null>(null);
  const [error, setError] = useState<string>();
  const [created, setCreated] = useState<AdminTeam | null>(null);
  const [filter, setFilter] = useState("");

  const run = useCallback(
    async (body?: object) => {
      const r = await call<AdminTeam[]>("/api/admin/teams", body);
      if (r.data) {
        setTeams(r.data);
        setError(undefined);
      } else setError(r.error);
      return r;
    },
    [call],
  );

  useEffect(() => {
    if (password) queueMicrotask(() => void run());
  }, [password, run]);

  if (password === undefined) return null;
  if (!password) return <AdminLogin onLogin={login} error={error} />;

  const q = filter.trim().toLowerCase();
  const shown = (teams ?? []).filter(
    (t) =>
      !q ||
      t.name.toLowerCase().includes(q) ||
      String(t.number) === q.replace(/\D/g, "") ||
      t.members.some((m) => m.name.toLowerCase().includes(q)),
  );
  const people = (teams ?? []).reduce((n, t) => n + t.members.length, 0);

  return (
    <div className={`paper ${styles.page}`}>
      <header className={styles.head}>
        <h1 className="heading">TEAMS</h1>
        <p className="label">
          {teams ? `${teams.length} TEAMS · ${people} PEOPLE · ${teams.filter((t) => t.joined_at).length} JOINED` : "LOADING…"}
        </p>
        <button className="btn" onClick={() => run()}>
          REFRESH
        </button>
      </header>

      {error && (
        <p className={`state-wrong ${styles.banner}`} role="alert">
          {error}
        </p>
      )}

      <AddTeam
        onAdd={async (name, members) => {
          const before = new Set((teams ?? []).map((t) => t.id));
          const r = await run({ action: "create", name, members });
          const t = r.data?.find((x) => !before.has(x.id));
          if (t) setCreated(t);
          return !!r.data;
        }}
      />

      {created && (
        <div className={`ink ${styles.created}`} role="status">
          <p className="label">NEW TEAM · TELL THEM THIS NUMBER</p>
          <p className={styles.bigCode}>TEAM {created.number}</p>
          <p>{created.named_at ? created.name : "THEY'LL TYPE THEIR NAME WHEN JOINING"}</p>
          <button className="label" onClick={() => setCreated(null)}>
            DISMISS ×
          </button>
        </div>
      )}

      <input
        className={`input ${styles.search}`}
        placeholder="SEARCH NUMBER, NAME OR PERSON"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        aria-label="Search teams"
      />

      <div className={styles.grid}>
        {shown.map((t) => (
          // Keyed on content so a saved/moved roster resets the card's local edits.
          <TeamCard key={`${t.id}:${t.name}:${t.members.map((m) => m.id).join(",")}`} team={t} teams={teams ?? []} run={run} />
        ))}
      </div>
    </div>
  );
}

function AddTeam({ onAdd }: { onAdd: (name: string, members: string[]) => Promise<boolean> }) {
  const [name, setName] = useState("");
  const [members, setMembers] = useState(["", "", ""]);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={styles.add}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        if (await onAdd(name, members)) {
          setName("");
          setMembers(["", "", ""]);
        }
        setBusy(false);
      }}
    >
      <p className="label">ADD WALK-IN TEAM · GETS THE NEXT NUMBER · NAME OPTIONAL (THEY CAN TYPE IT)</p>
      <input className="input" placeholder="NAME · OPT" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_TEAM_NAME} aria-label="Team name (optional)" />
      {members.map((m, i) => (
        <input
          key={i}
          className="input"
          placeholder={`MEMBER ${i + 1}${i ? " · OPT" : ""}`}
          value={m}
          maxLength={40}
          aria-label={`Member ${i + 1}`}
          onChange={(e) => setMembers(members.map((x, j) => (j === i ? e.target.value : x)))}
        />
      ))}
      <button className="btn" disabled={busy}>
        {busy ? "ADDING…" : "ADD TEAM"}
      </button>
    </form>
  );
}

function TeamCard({
  team,
  teams,
  run,
}: {
  team: AdminTeam;
  teams: AdminTeam[];
  run: (body?: object) => Promise<{ data?: AdminTeam[] }>;
}) {
  const [name, setName] = useState(team.name);
  const [members, setMembers] = useState(team.members.map((m) => m.name));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = name !== team.name || members.join("\n") !== team.members.map((m) => m.name).join("\n");

  const act = async (body: object) => {
    setBusy(true);
    await run(body);
    setBusy(false);
  };

  return (
    <article className={styles.card} aria-busy={busy}>
      <div className={styles.cardHead}>
        <span className={styles.code}>TEAM {team.number ?? "?"}</span>
        <span className="label">
          {team.is_test ? "TEST · " : ""}
          {team.named_at ? "" : "NAME NOT SET · "}
          {team.joined_at ? "JOINED" : "NOT JOINED"}
        </span>
      </div>
      <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_TEAM_NAME} aria-label="Team name" />

      <ol className={styles.members}>
        {members.map((m, i) => {
          const saved = team.members[i];
          return (
            <li key={i} className={styles.member}>
              <input
                className="input"
                value={m}
                maxLength={40}
                aria-label={`Member ${i + 1}`}
                onChange={(e) => setMembers(members.map((x, j) => (j === i ? e.target.value : x)))}
              />
              {saved && saved.name === m && (
                <select
                  className="input"
                  aria-label={`Move ${m} to another team`}
                  value=""
                  disabled={busy}
                  onChange={(e) => e.target.value && act({ action: "move", memberId: saved.id, toTeamId: Number(e.target.value) })}
                >
                  <option value="">MOVE TO…</option>
                  {teams
                    .filter((t) => t.id !== team.id)
                    .map((t) => (
                      <option key={t.id} value={t.id} disabled={t.members.length >= MAX_MEMBERS}>
                        {t.number} · {t.name}
                        {t.members.length >= MAX_MEMBERS ? " (FULL)" : ` (${t.members.length})`}
                      </option>
                    ))}
                </select>
              )}
              <button
                type="button"
                className={styles.x}
                aria-label={`Remove ${m || "member"}`}
                onClick={() => setMembers(members.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </li>
          );
        })}
      </ol>
      {members.length < MAX_MEMBERS && (
        <button type="button" className={styles.link} onClick={() => setMembers([...members, ""])}>
          + ADD MEMBER
        </button>
      )}

      <div className={styles.actions}>
        <button className="btn" disabled={!dirty || busy || !name.trim()} onClick={() => act({ action: "update", id: team.id, name, members })}>
          SAVE
        </button>
        {team.joined_at && (
          <button
            type="button"
            className={styles.link}
            disabled={busy}
            title="Log out the device holding this number so the team can join again"
            onClick={() => act({ action: "release", id: team.id })}
          >
            RELEASE NUMBER
          </button>
        )}
        {dirty && (
          <button type="button" className={styles.link} onClick={() => { setName(team.name); setMembers(team.members.map((m) => m.name)); }}>
            UNDO
          </button>
        )}
        {confirmDelete ? (
          <>
            <button className="btn" disabled={busy} onClick={() => act({ action: "delete", id: team.id })}>
              YES, DELETE
            </button>
            <button type="button" className={styles.link} onClick={() => setConfirmDelete(false)}>
              CANCEL
            </button>
          </>
        ) : (
          <button type="button" className={styles.link} onClick={() => setConfirmDelete(true)}>
            DELETE TEAM
          </button>
        )}
      </div>
    </article>
  );
}
