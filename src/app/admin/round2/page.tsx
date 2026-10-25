"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { AdminR2 } from "@/app/api/admin/round2/route";
import { AdminLogin } from "@/components/AdminLogin";
import { Barber } from "@/components/Barber";
import { Board } from "@/components/Board";
import { formatClock, r2Elapsed, type GameState } from "@/lib/game";
import { MIN_LOOP, STEP_LABEL } from "@/lib/round2";
import { useAdmin } from "@/lib/use-admin";
import { useGameState, useServerNow } from "@/lib/use-game-state";
import { totalRows } from "@/screens/Round2";
import styles from "../admin.module.css";

const PHASE = { idle: "NOT STARTED", build: "BUILD", crack: "CRACK", wrapup: "WRAP-UP" } as const;

// Round 2 host page: phase clocks, crack loop setup, fortresses, live totals.
export default function Round2Admin() {
  const { password, login, call } = useAdmin();
  const { state, apply } = useGameState();
  const now = useServerNow();
  const [view, setView] = useState<AdminR2 | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [swap, setSwap] = useState({ a: "", b: "" });

  const act = useCallback(
    async (body: object) => {
      setBusy(true);
      const r = await call<{ view: AdminR2; state: GameState }>("/api/admin/round2", body);
      setBusy(false);
      setError(r.error);
      if (r.data) {
        setView(r.data.view);
        apply(r.data.state);
      }
      return !r.error;
    },
    [call, apply],
  );

  useEffect(() => {
    if (!password) return;
    let alive = true;
    const load = () => call<{ view: AdminR2 }>("/api/admin/round2").then((r) => alive && r.data && setView(r.data.view));
    queueMicrotask(load);
    const id = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [password, call]);

  if (password === undefined) return null;
  if (!password) return <AdminLogin onLogin={login} error={error} />;
  if (!state || !view) return <p className={`paper ${styles.loading}`}>LOADING ROUND 2…</p>;

  const phase = state.r2_phase;
  const left = Math.max(0, state.r2_duration_ms - r2Elapsed(state, now));
  const running = !!state.r2_since && left > 0;
  const clock = (op: string, extra?: object) => act({ action: "clock", op, ...extra });
  const removed = view.teams.filter((t) => !t.inLoop);
  const showSolutions = reveal || phase === "wrapup";
  const extra = view.joined - view.pairs;

  return (
    <div className={`paper ${styles.main}`}>
      <div className={styles.row}>
        <Link className={styles.link} href="/admin">
          ← CONTROL PANEL
        </Link>
        <Link className={styles.link} href="/admin/teams">
          MANAGE TEAMS →
        </Link>
      </div>

      {error && (
        <p className="state-wrong" role="alert" style={{ padding: "8px 16px" }}>
          {error}
        </p>
      )}

      <section className={styles.block}>
        <p className="label">
          ROUND 2 · FORTRESS · {PHASE[phase]}
          {phase !== "idle" && ` · ${running ? "RUNNING" : left === 0 ? "TIME UP" : "PAUSED"}`}
          {state.page !== "round2" && " · SCREENS ARE NOT ON THE ROUND 2 PAGE"}
        </p>
        <div className={styles.row}>
          <span role="timer" aria-label={`Time left ${formatClock(left)}`}>
            <Barber size={66}>{phase === "idle" ? "--:--" : formatClock(left)}</Barber>
          </span>
          <div className={styles.navBtns}>
            {phase === "idle" && (
              <button className="btn" disabled={busy || view.joined < MIN_LOOP} onClick={() => act({ action: "build_start" })}>
                ▶ START BUILD (10:00)
              </button>
            )}
            {phase === "idle" && view.joined < MIN_LOOP && (
              <p className="label">
                NEEDS {MIN_LOOP}+ JOINED TEAMS · {view.joined} NOW
              </p>
            )}
            {phase === "build" && (
              <button
                className="btn"
                disabled={busy || view.clashes > 0 || view.loop.length < MIN_LOOP}
                onClick={() => act({ action: "crack_start" })}
              >
                ▶ START CRACK (27:00)
              </button>
            )}
            {phase === "crack" && (
              <button className="btn" disabled={busy} onClick={() => act({ action: "wrapup_start" })}>
                ▶ START WRAP-UP (5:00)
              </button>
            )}
          </div>
        </div>
        {phase !== "idle" && (
          <div className={styles.navBtns}>
            {running ? (
              <button className="btn" disabled={busy} onClick={() => clock("pause")}>
                ❚❚ PAUSE
              </button>
            ) : (
              <button className="btn" disabled={busy || left === 0} onClick={() => clock("resume")}>
                ▶ RESUME
              </button>
            )}
            <button className="btn" disabled={busy} onClick={() => clock("add", { ms: 60_000 })}>
              +1 MIN
            </button>
            <button className="btn" disabled={busy} onClick={() => clock("add", { ms: -60_000 })}>
              −1 MIN
            </button>
            <button className="btn" disabled={busy || left === 0} onClick={() => clock("end")}>
              END {PHASE[phase]} NOW
            </button>
          </div>
        )}
        <p className="label">
          {phase === "idle" && "START BUILD deals a pair to every joined team and switches screens to Round 2."}
          {phase === "build" && "END BUILD locks any unlocked fortress with FLIP. START CRACK does the same, then reveals rivals."}
          {phase === "crack" && "Paused time doesn't count. Ending early keeps T at the full length, so points don't change."}
          {phase === "wrapup" && "Solutions are shown below and on every team's screen."}
        </p>
        <div className={styles.navBtns}>
          {confirmReset ? (
            <>
              <button
                className="btn"
                disabled={busy}
                onClick={async () => {
                  await act({ action: "reset" });
                  setConfirmReset(false);
                }}
              >
                YES · WIPE ROUND 2
              </button>
              <button className="btn" onClick={() => setConfirmReset(false)}>
                KEEP
              </button>
            </>
          ) : (
            <button className="btn" disabled={busy || phase === "idle"} onClick={() => setConfirmReset(true)}>
              RESET ROUND 2
            </button>
          )}
        </div>
      </section>

      <section className={styles.block} aria-label="Notices">
        <p className="label">TEAMS & PAIRS</p>
        {phase === "idle" ? (
          <p>
            {view.joined} TEAMS JOINED · {view.pairs} PAIRS
          </p>
        ) : (
          <p>
            {view.teams.length} TEAMS IN ROUND 2 · {view.loop.length} IN THE CRACK LOOP · {view.pairs} PAIRS
          </p>
        )}
        {phase === "idle" && extra > 0 && (
          <p className="ink" role="alert" style={{ padding: "8px 16px" }}>
            ⚠ {view.joined} teams, {view.pairs} pairs: {extra} pair{extra > 1 ? "s" : ""} will be reused.
          </p>
        )}
        {view.reused.map((r) => (
          <p key={r.pair} className="label">
            PAIR {r.pair}: {r.teams.join(", ")}
          </p>
        ))}
        {view.late.length > 0 && (
          <p className="ink" role="alert" style={{ padding: "8px 16px" }}>
            ⚠ JOINED AFTER BUILD STARTED · NOT IN ROUND 2: {view.late.map((t) => `${t.number} ${t.name}`).join(", ")}
          </p>
        )}
      </section>

      {phase !== "idle" && (
        <section className={styles.block} aria-label="Crack loop">
          <p className="label">
            CRACK LOOP · {phase === "build" ? "HIDDEN FROM TEAMS UNTIL CRACK STARTS" : "FROZEN"} ·{" "}
            {view.clashes ? `⚠ ${view.clashes} CLASH${view.clashes > 1 ? "ES" : ""}` : "✓ NO TEAM CRACKS ITS OWN PAIR"}
          </p>
          {view.clashes > 0 && (
            <p className="state-wrong" role="alert" style={{ padding: "8px 16px" }}>
              ⚠ A team would crack a line from its own pair. RESHUFFLE or SWAP teams; START CRACK stays off until fixed.
            </p>
          )}
          {view.loop.length < MIN_LOOP && <p className="state-wrong" style={{ padding: "8px 16px" }}>⚠ Crack needs at least {MIN_LOOP} teams in the loop.</p>}
          {phase === "build" && (
            <div className={styles.navBtns}>
              <button className="btn" disabled={busy} onClick={() => act({ action: "shuffle" })}>
                RESHUFFLE
              </button>
              <span className={styles.inline}>
                {(["a", "b"] as const).map((k) => (
                  <select
                    key={k}
                    className="input"
                    value={swap[k]}
                    aria-label={`Swap team ${k.toUpperCase()}`}
                    onChange={(e) => setSwap((s) => ({ ...s, [k]: e.target.value }))}
                  >
                    <option value="">TEAM…</option>
                    {view.loop.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.number} · {t.name}
                      </option>
                    ))}
                  </select>
                ))}
                <button
                  className="btn"
                  disabled={busy || !swap.a || !swap.b || swap.a === swap.b}
                  onClick={async () => {
                    if (await act({ action: "swap", a: Number(swap.a), b: Number(swap.b) })) setSwap({ a: "", b: "" });
                  }}
                >
                  SWAP
                </button>
              </span>
            </div>
          )}
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>TEAM</th>
                  <th>CRACKS FORTRESS A OF</th>
                  <th>CRACKS FORTRESS B OF</th>
                  <th>CHECK</th>
                  {phase === "build" && <th />}
                </tr>
              </thead>
              <tbody>
                {view.loop.map((t) => (
                  <tr key={t.id}>
                    <td>
                      {t.number} · {t.name}
                    </td>
                    <td>{t.cracksA}</td>
                    <td>{t.cracksB}</td>
                    <td>{t.clash ? "⚠ OWN PAIR" : "✓"}</td>
                    {phase === "build" && (
                      <td>
                        <button className="btn" disabled={busy} onClick={() => act({ action: "remove", team: t.id })}>
                          REMOVE
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {removed.length > 0 && (
            <div className={styles.navBtns}>
              <span className="label">REMOVED (OUT OF ROUND 2):</span>
              {removed.map((t) => (
                <button
                  key={t.id}
                  className="btn"
                  disabled={busy || phase !== "build"}
                  onClick={() => act({ action: "restore", team: t.id })}
                >
                  {phase === "build" ? "ADD BACK " : ""}
                  {t.number} · {t.name}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {phase !== "idle" && (
        <section className={styles.block} aria-label="Fortresses">
          <div className={styles.row}>
            <p className="label">
              FORTRESSES · {view.teams.reduce((n, t) => n + t.forts.filter((f) => f.locked).length, 0)}/{view.teams.length * 2} LOCKED
              {phase !== "build" && ` · ${view.teams.reduce((n, t) => n + t.forts.filter((f) => f.cracked_ms !== null).length, 0)} CRACKED`}
            </p>
            {phase !== "wrapup" && (
              <button className="btn" onClick={() => setReveal((r) => !r)}>
                {reveal ? "HIDE SOLUTIONS" : "SHOW SOLUTIONS (NOT ON THE PROJECTOR)"}
              </button>
            )}
          </div>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>TEAM</th>
                  <th>PAIR</th>
                  <th>FORT</th>
                  <th>STATUS</th>
                  <th>CRACKER</th>
                  <th>CLUES</th>
                  {showSolutions && <th>LINE · STEPS · CIPHERTEXT</th>}
                </tr>
              </thead>
              <tbody>
                {view.teams.flatMap((t) =>
                  t.forts.map((f) => (
                    <tr key={f.id} className={t.inLoop ? undefined : styles.dim}>
                      <td>{f.side === "A" ? `${t.number} · ${t.name}` : ""}</td>
                      <td>{f.side === "A" ? t.pair : ""}</td>
                      <td>{f.side}</td>
                      <td>
                        {f.cracked_ms !== null
                          ? `✓ CRACKED ${formatClock(f.cracked_ms)}`
                          : f.locked
                            ? "LOCKED"
                            : "BUILDING…"}
                      </td>
                      <td>{f.cracker ?? "—"}</td>
                      <td>{f.clue_level}</td>
                      {showSolutions && (
                        <td style={{ whiteSpace: "normal" }}>
                          {f.line}
                          <br />
                          <span className="label">
                            {f.steps ? f.steps.map((s) => STEP_LABEL[s]).join(" → ") : "NO STEPS YET"} · {f.ciphertext ?? ""}
                          </span>
                        </td>
                      )}
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className={styles.block}>
        <Board rows={totalRows(view.board)} title="LIVE RANKING · R1 + R2" />
      </section>
    </div>
  );
}
