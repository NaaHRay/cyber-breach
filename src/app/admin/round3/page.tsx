"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { AdminR3, AdminR3Team } from "@/app/api/admin/round3/route";
import { AdminLogin } from "@/components/AdminLogin";
import { Barber } from "@/components/Barber";
import { Board } from "@/components/Board";
import { formatClock, r3Elapsed, type GameState } from "@/lib/game";
import { useAdmin } from "@/lib/use-admin";
import { useGameState, useServerNow } from "@/lib/use-game-state";
import { finalRows } from "@/screens/Round3";
import styles from "../admin.module.css";

const PHASE = { idle: "NOT STARTED", running: "RUNNING", reveal: "REVEALED" } as const;

// Round 3 host page: clock, every team's credits/purchases/accusations, overrides, reveal.
export default function Round3Admin() {
  const { password, login, call } = useAdmin();
  const { state, apply } = useGameState();
  const now = useServerNow();
  const [view, setView] = useState<AdminR3 | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"reset" | "reveal" | null>(null);
  const [showSolution, setShowSolution] = useState(false);

  const act = useCallback(
    async (body: object) => {
      setBusy(true);
      const r = await call<{ view: AdminR3; state: GameState }>("/api/admin/round3", body);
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
    const load = () => call<{ view: AdminR3 }>("/api/admin/round3").then((r) => alive && r.data && setView(r.data.view));
    queueMicrotask(load);
    const id = setInterval(load, 4000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [password, call]);

  if (password === undefined) return null;
  if (!password) return <AdminLogin onLogin={login} error={error} />;
  if (!state || !view) return <p className={`paper ${styles.loading}`}>LOADING ROUND 3…</p>;

  const phase = state.r3_phase;
  const left = Math.max(0, state.r3_duration_ms - r3Elapsed(state, now));
  const running = !!state.r3_since && left > 0;
  const clock = (op: string, extra?: object) => act({ action: "clock", op, ...extra });
  const accused = view.teams.filter((t) => t.accusations.length).length;
  const twoStep = (which: "reset" | "reveal", label: string, body: object) =>
    confirm === which ? (
      <>
        <button
          className="btn"
          disabled={busy}
          onClick={async () => {
            await act(body);
            setConfirm(null);
          }}
        >
          YES · {label}
        </button>
        <button className="btn" onClick={() => setConfirm(null)}>
          NO
        </button>
      </>
    ) : (
      <button className="btn" disabled={busy} onClick={() => setConfirm(which)}>
        {label}
      </button>
    );

  return (
    <div className={`paper ${styles.main}`}>
      <div className={styles.row}>
        <Link className={styles.link} href="/admin">
          ← CONTROL PANEL
        </Link>
        <Link className={styles.link} href="/admin/round2">
          ROUND 2 CONTROLS →
        </Link>
      </div>

      {error && (
        <p className="state-wrong" role="alert" style={{ padding: "8px 16px" }}>
          {error}
        </p>
      )}

      <section className={styles.block}>
        <p className="label">
          ROUND 3 · THE MOLE · {PHASE[phase]}
          {phase === "running" && ` · ${running ? "CLOCK RUNNING" : left === 0 ? "TIME UP" : "PAUSED"}`}
          {state.page !== "round3" && " · SCREENS ARE NOT ON THE ROUND 3 PAGE"}
        </p>
        <div className={styles.row}>
          <span role="timer" aria-label={`Time left ${formatClock(left)}`}>
            <Barber size={66}>{phase === "idle" ? "--:--" : formatClock(left)}</Barber>
          </span>
          <div className={styles.navBtns}>
            {phase === "idle" && (
              <button className="btn" disabled={busy} onClick={() => act({ action: "start" })}>
                ▶ START ROUND 3 (35:00)
              </button>
            )}
            {phase === "running" && twoStep("reveal", "REVEAL · SHOW SOLUTION + SCORES", { action: "reveal" })}
          </div>
        </div>
        {phase === "running" && (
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
              END ROUND 3 NOW
            </button>
          </div>
        )}
        <p className="ink" style={{ padding: "8px 16px" }}>
          HOST NOTE · Round 3 runs past 12:00. Tell teams at the start that the story&apos;s noon is not today&apos;s noon.
        </p>
        <p className="label">
          {view.teams.length} TEAMS · {accused} ACCUSED · TEAMS SEE R1 + R2 ONLY UNTIL THE REVEAL
        </p>
        <div className={styles.navBtns}>{phase !== "idle" && twoStep("reset", "RESET ROUND 3", { action: "reset" })}</div>
      </section>

      <section className={styles.block} aria-label="Teams">
        <p className="label">TEAMS · PRICES NOW: {view.prices.map((p) => `${p.name} ${p.price}`).join(" · ")}</p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>TEAM</th>
                <th>CREDITS</th>
                <th>EVIDENCE · BUFFS</th>
                <th>ACCUSATION</th>
                <th>R3 (ACC + REASON + EVID + STAKE + CREDITS)</th>
                <th>OVERRIDE STAKE · SCORE</th>
              </tr>
            </thead>
            <tbody>
              {view.teams.map((t) => (
                <TeamRow key={t.id} t={t} busy={busy} act={act} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.block} aria-label="Live feed">
        <p className="label">LIVE FEED (WHAT TEAMS SEE)</p>
        {view.feed.length === 0 && <p className="label">NOTHING YET</p>}
        {view.feed.map((f, i) => (
          <p key={i}>
            <span className="label">{formatClock(f.t)} </span>
            {f.text}
          </p>
        ))}
      </section>

      <section className={styles.block} aria-label="Solution">
        <div className={styles.row}>
          <p className="label">SOLUTION · ADMIN ONLY UNTIL THE REVEAL</p>
          {phase !== "reveal" && (
            <button className="btn" onClick={() => setShowSolution((v) => !v)}>
              {showSolution ? "HIDE" : "SHOW (NOT ON THE PROJECTOR)"}
            </button>
          )}
        </div>
        {(showSolution || phase === "reveal") && view.solution.map((line) => <p key={line}>{line}</p>)}
      </section>

      <section className={styles.block}>
        <Board rows={finalRows(view.board)} title="RANKING · R1 + R2 + R3 (HOST VIEW)" />
      </section>
    </div>
  );
}

function TeamRow({ t, busy, act }: { t: AdminR3Team; busy: boolean; act: (b: object) => Promise<boolean> }) {
  const [stake, setStake] = useState(t.adjust.stake === null ? "" : String(t.adjust.stake));
  const [score, setScore] = useState(t.adjust.score === null ? "" : String(t.adjust.score));
  const s = t.score;
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  return (
    <tr>
      <td>
        {t.number} · {t.name}
      </td>
      <td>
        {t.credits}
        {t.frozenFor > 0 && <span className="label"> · FROZEN {formatClock(t.frozenFor)}</span>}
      </td>
      <td style={{ whiteSpace: "normal", minWidth: 220 }}>
        {t.owned.join(", ") || "—"}
        <br />
        <span className="label">
          {t.shields ? `${t.shields} SHIELD · ` : ""}
          {t.second ? "SECOND CHANCE · " : ""}
          {t.status === "second" ? "MAY ACCUSE AGAIN" : ""}
        </span>
      </td>
      <td>
        {t.accusations.length === 0
          ? "—"
          : t.accusations.map((a) => (
              <div key={a.attempt}>
                {a.correct ? "✓" : "×"} {a.suspect.toUpperCase()} · {formatClock(a.t)} · STAKE {a.stake}
              </div>
            ))}
      </td>
      <td>
        {s.accusation} + {s.reasoning} + {s.evidence} + {s.stake} + {s.credits} = <strong>{s.total}</strong>
      </td>
      <td>
        <form
          className={styles.inline}
          onSubmit={(e) => {
            e.preventDefault();
            act({ action: "adjust", team: t.id, stake: num(stake), score: num(score) });
          }}
        >
          <input className="input" style={{ width: 70 }} placeholder="stake" value={stake} onChange={(e) => setStake(e.target.value)} aria-label={`Stake override for ${t.name}`} />
          <input className="input" style={{ width: 90 }} placeholder="score" value={score} onChange={(e) => setScore(e.target.value)} aria-label={`Score override for ${t.name}`} />
          <button className="btn" disabled={busy}>
            SAVE
          </button>
        </form>
      </td>
    </tr>
  );
}
