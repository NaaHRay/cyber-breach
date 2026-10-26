"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { AdminTeam } from "@/app/api/admin/teams/route";
import type { AdminRow, BoardRow } from "@/app/api/round1/route";
import { AdminLogin } from "@/components/AdminLogin";
import { Barber } from "@/components/Barber";
import { parseClock } from "@/lib/clock";
import { formatClock, PAGES, remainingMs, ROUND_INFO, type GameState } from "@/lib/game";
import { useAdmin } from "@/lib/use-admin";
import { useGameState, useServerNow } from "@/lib/use-game-state";
import { useOnline } from "@/lib/use-presence";
import styles from "./admin.module.css";

// Host control panel: pages, timer, broadcast, who's online.
export default function AdminPanel() {
  const { password, login, call } = useAdmin();
  const { state, link, apply } = useGameState();
  const now = useServerNow();
  const online = useOnline();
  const [teams, setTeams] = useState<AdminTeam[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const act = useCallback(
    async (body: object) => {
      setBusy(true);
      const r = await call<GameState>("/api/admin/state", body);
      setBusy(false);
      setError(r.error);
      if (r.data) apply(r.data);
      return !r.error;
    },
    [call, apply],
  );

  useEffect(() => {
    if (!password) return;
    let alive = true;
    const load = () => call<AdminTeam[]>("/api/admin/teams").then((r) => alive && r.data && setTeams(r.data));
    queueMicrotask(load);
    const id = setInterval(load, 10_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [password, call]);

  if (password === undefined) return null;
  if (!password) return <AdminLogin onLogin={login} error={error} />;
  if (!state) return <p className={`paper ${styles.loading}`}>CONNECTING… ({link.toUpperCase()})</p>;

  const idx = PAGES.findIndex((p) => p.id === state.page);
  const current = PAGES[idx] ?? PAGES[0];
  const ms = remainingMs(state, now);
  const running = !!state.timer_ends_at;
  // Every row in the teams table, test teams included (and called out) so the total matches the database.
  const onlineCount = teams.filter((t) => t.number !== null && online.has(t.number)).length;
  const testCount = teams.filter((t) => t.is_test).length;
  const go = (page: string) => act({ type: "page", page });

  return (
    <div className={`paper ${styles.page}`}>
      <nav className={styles.pages} aria-label="Pages">
        <p className="label">PAGES</p>
        <ol>
          {PAGES.map((p, i) => (
            <li key={p.id}>
              <button
                className={p.id === state.page ? styles.pageOn : styles.pageBtn}
                aria-current={p.id === state.page ? "page" : undefined}
                disabled={busy}
                onClick={() => go(p.id)}
              >
                {p.id === state.page ? "▶ " : ""}
                {i + 1} {p.label}
                {p.id === "results" && state.projector_results ? " · PROJECTOR" : ""}
              </button>
            </li>
          ))}
        </ol>
        <Link className={styles.link} href="/admin/teams">
          MANAGE TEAMS →
        </Link>
        <Link className={styles.link} href="/admin/round2">
          ROUND 2 CONTROLS →
        </Link>
        <Link className={styles.link} href="/admin/round3">
          ROUND 3 CONTROLS →
        </Link>
        <a className={styles.link} href="/projector" target="_blank" rel="noreferrer">
          OPEN PROJECTOR SCREEN ↗
        </a>
      </nav>

      <main className={styles.main}>
        {error && (
          <p className="state-wrong" role="alert" style={{ padding: "8px 16px" }}>
            {error}
          </p>
        )}

        <section className={styles.block}>
          <div className={styles.row}>
            <div>
              <p className="label">NOW SHOWING</p>
              <Barber as="h1" size={44}>
                {current.label}
              </Barber>
            </div>
            <div className={styles.navBtns}>
              <button className="btn" disabled={busy || idx <= 0} onClick={() => go(PAGES[idx - 1].id)}>
                ← BACK
              </button>
              <button className="btn" disabled={busy || idx >= PAGES.length - 1} onClick={() => go(PAGES[idx + 1].id)}>
                NEXT →
              </button>
            </div>
          </div>
          <p className="label">
            {onlineCount}/{teams.length} TEAMS ONLINE{testCount ? ` (${testCount} TEST)` : ""} ·{" "}
            {teams.filter((t) => t.joined_at).length} JOINED ·{" "}
            {link === "live" ? "● LIVE" : link.toUpperCase()}
          </p>
        </section>

        {state.projector_results && (
          <section className={styles.block}>
            <p className="label">RESULTS · ON THE PROJECTOR ONLY · TEAMS STILL ON {current.label.toUpperCase()}</p>
            <div className={styles.row}>
              <button className="btn" disabled={busy} onClick={() => act({ type: "results_all" })}>
                SHOW ALL · RESULTS ON EVERY SCREEN
              </button>
              <button className="btn" disabled={busy} onClick={() => go(state.page)}>
                HIDE · PROJECTOR BACK TO {current.label.toUpperCase()}
              </button>
            </div>
          </section>
        )}

        <TimerBlock ms={ms} running={running} duration={state.timer_duration_ms} busy={busy} act={act} />

        <Round1Block startedAt={state.round1_started_at} busy={busy} act={act} call={call} />

        <section className={styles.block}>
          <p className="label">GAME</p>
          <div className={styles.row}>
            <button className="btn" disabled={busy} onClick={() => act({ type: "paused", paused: !state.paused })}>
              {state.paused ? "▶ RESUME SCREENS" : "❚❚ PAUSE SCREENS"}
            </button>
            <label className={styles.inline}>
              <span className="label">WAITING ROOM PREVIEWS</span>
              <select
                className="input"
                value={state.next_round}
                disabled={busy}
                onChange={(e) => act({ type: "next_round", round: Number(e.target.value) })}
              >
                {Object.entries(ROUND_INFO).map(([n, r]) => (
                  <option key={n} value={n}>
                    ROUND {n} · {r.name}
                  </option>
                ))}
                <option value={0}>RESULTS</option>
              </select>
            </label>
          </div>
          {state.paused && <p className="label">SCREENS SHOW “PAUSED”</p>}
        </section>

        <Broadcast current={state.broadcast} busy={busy} act={act} />

        <section className={styles.block}>
          <p className="label">TEAMS</p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>NAME</th>
                  <th>PEOPLE</th>
                  <th>STATUS</th>
                  <th>SCREEN</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((t) => {
                  const o = t.number !== null ? online.get(t.number) : undefined;
                  const stale = o && o.page !== state.page;
                  return (
                    <tr key={t.id} className={o ? undefined : styles.dim}>
                      <td>{t.number}</td>
                      <td>
                        {t.name}
                        {!t.named_at && <span className="label"> · NOT NAMED</span>}
                      </td>
                      <td>{t.members.length}</td>
                      <td>{o ? "● ONLINE" : t.joined_at ? "○ JOINED · OFFLINE" : "— NOT JOINED"}</td>
                      <td>{o ? `${PAGES.find((p) => p.id === o.page)?.label ?? o.page}${stale ? " ⚠ BEHIND" : ""}` : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

function TimerBlock({
  ms,
  running,
  duration,
  busy,
  act,
}: {
  ms: number;
  running: boolean;
  duration: number;
  busy: boolean;
  act: (b: object) => Promise<boolean>;
}) {
  const [setTo, setSetTo] = useState("");
  const parsed = parseClock(setTo);
  const t = (op: string, extra?: object) => act({ type: "timer", op, ...extra });

  return (
    <section className={styles.block}>
      <p className="label">
        TIMER · {running ? "RUNNING" : ms === duration ? "READY" : "PAUSED"} · RESET GOES TO {formatClock(duration)}
      </p>
      <div className={styles.row}>
        <span role="timer" aria-label={`Time left ${formatClock(ms)}`}>
          <Barber size={66}>{formatClock(ms)}</Barber>
        </span>
        <div className={styles.navBtns}>
          {running ? (
            <button className="btn" disabled={busy} onClick={() => t("pause")}>
              ❚❚ PAUSE TIMER
            </button>
          ) : (
            <button className="btn" disabled={busy || ms === 0} onClick={() => t("start")}>
              ▶ {ms === duration ? "START" : "RESUME"} TIMER
            </button>
          )}
          <button className="btn" disabled={busy} onClick={() => t("reset")}>
            RESET
          </button>
        </div>
      </div>
      <div className={styles.row}>
        <button className="btn" disabled={busy} onClick={() => t("add", { ms: 60_000 })}>
          +1 MIN
        </button>
        <button className="btn" disabled={busy} onClick={() => t("add", { ms: -60_000 })}>
          −1 MIN
        </button>
        <button className="btn" disabled={busy} onClick={() => t("add", { ms: 10_000 })}>
          +10 S
        </button>
        <form
          className={styles.inline}
          onSubmit={async (e) => {
            e.preventDefault();
            if (parsed !== null && (await t("set", { ms: parsed }))) setSetTo("");
          }}
        >
          <input
            className="input"
            style={{ width: 140 }}
            placeholder="7:30"
            value={setTo}
            onChange={(e) => setSetTo(e.target.value)}
            aria-label="Set timer to (minutes, m:ss or seconds)"
          />
          <button className="btn" disabled={busy || parsed === null}>
            SET
          </button>
        </form>
      </div>
    </section>
  );
}

const R1_CELL = { solved: "✓", open: "▶ OPEN", timeout: "× TIMED OUT", locked: "LOCKED" } as const;

function Round1Block({
  startedAt,
  busy,
  act,
  call,
}: {
  startedAt: string | null;
  busy: boolean;
  act: (b: object) => Promise<boolean>;
  call: ReturnType<typeof useAdmin>["call"];
}) {
  const [data, setData] = useState<{ board: BoardRow[]; detail: AdminRow[] }>();
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => call<{ board: BoardRow[]; detail: AdminRow[] }>("/api/round1").then((r) => alive && r.data && setData(r.data));
    queueMicrotask(load);
    const id = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [startedAt, call]);
  const detail = new Map(data?.detail.map((d) => [d.number, d]));

  return (
    <section className={styles.block}>
      <p className="label">
        ROUND 1 · DECODE ·{" "}
        {startedAt ? `STARTED ${new Date(startedAt).toLocaleTimeString()} · LEVEL CLOCKS DON'T PAUSE` : "NOT STARTED"}
      </p>
      <div className={styles.row}>
        {!startedAt && (
          <button className="btn" disabled={busy} onClick={() => act({ type: "round1_start" })}>
            ▶ START ROUND 1
          </button>
        )}
        {confirmReset ? (
          <>
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                await act({ type: "round1_reset" });
                setConfirmReset(false);
              }}
            >
              YES · WIPE ALL ROUND 1 ANSWERS
            </button>
            <button className="btn" onClick={() => setConfirmReset(false)}>
              KEEP
            </button>
          </>
        ) : (
          <button className="btn" disabled={busy} onClick={() => setConfirmReset(true)}>
            RESET ROUND 1
          </button>
        )}
      </div>
      {!startedAt && <p className="label">START opens the Round 1 page, opens level 1 for every team and starts a 40:00 timer.</p>}
      {!!data?.board.length && (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>#</th>
                <th>TEAM</th>
                <th>NOW</th>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <th key={n}>L{n}</th>
                ))}
                <th>WRONG</th>
                <th>TOTAL /600</th>
              </tr>
            </thead>
            <tbody>
              {data.board.map((t, i) => (
                <tr key={t.number}>
                  <td>{i + 1}</td>
                  <td>
                    {t.number} · {t.name}
                  </td>
                  <td>{t.finished ? "DONE" : t.level ? `L${t.level}` : "—"}</td>
                  {detail.get(t.number)?.levels.map((l, j) => (
                    <td key={j}>
                      {l.status === "solved" ? `${R1_CELL.solved} ${l.points}` : R1_CELL[l.status]}
                      {l.paid && <span className="label">{l.status === "solved" ? " · −30 CLUE" : " · CLUE BOUGHT"}</span>}
                    </td>
                  ))}
                  <td>{t.wrong}</td>
                  <td>{t.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Broadcast({ current, busy, act }: { current: string | null; busy: boolean; act: (b: object) => Promise<boolean> }) {
  const [text, setText] = useState("");
  return (
    <section className={styles.block}>
      <p className="label">BROADCAST {current ? "· ON SCREENS NOW:" : "· NOTHING SHOWING"}</p>
      {current && <p className="ink" style={{ padding: "8px 16px" }}>{current}</p>}
      <form
        className={styles.row}
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ type: "broadcast", text })) setText("");
        }}
      >
        <input
          className="input"
          style={{ flex: 1, minWidth: 200 }}
          maxLength={140}
          placeholder="MESSAGE TO EVERY SCREEN"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Broadcast message"
        />
        <button className="btn" disabled={busy || !text.trim()}>
          SEND
        </button>
        {current && (
          <button type="button" className="btn" disabled={busy} onClick={() => act({ type: "broadcast", text: null })}>
            CLEAR
          </button>
        )}
      </form>
    </section>
  );
}
