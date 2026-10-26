"use client";

import { Barber } from "@/components/Barber";
import { Board } from "@/components/Board";
import { Timer } from "@/components/Timer";
import { PAGES, r2Elapsed, r3Elapsed, remainingMs, ROUND_INFO, type GameState } from "@/lib/game";
import { useBoard } from "@/lib/use-board";
import { useGameState, useServerNow } from "@/lib/use-game-state";
import { finalRows } from "@/screens/Round3";
import styles from "./projector.module.css";

const R2_PHASE = { idle: "GET READY", build: "BUILD", crack: "CRACK", wrapup: "WRAP-UP" } as const;

// The big screen. No login, no controls: it follows the host's page like every team screen,
// showing only public things (clock, ranking, feed, and the solution once revealed).
export default function Projector() {
  const { state } = useGameState();
  const now = useServerNow();
  const data = useBoard(state ? `${state.page}${state.r3_phase}${state.projector_results}` : null);

  if (!state) return <div className={`ink ${styles.screen}`} />;

  const page = PAGES.find((p) => p.id === state.page) ?? PAGES[0];
  const { ms, running, show } = clockFor(state, now);
  const rows = data ? finalRows(data.board) : [];
  const ranking = (title: string) => (
    <div className={styles.board}>
      <Board rows={rows} title={title} />
    </div>
  );

  let body;
  if (state.page === "landing") {
    body = (
      <div className={styles.center}>
        <div className={`bold ${styles.titleBand}`}>
          <Barber as="h1" size="clamp(88px, 13vw, 260px)">
            {"CYBER\nBREACH"}
          </Barber>
        </div>
      </div>
    );
  } else if (state.page === "join") {
    body = ranking("LEADERBOARD");
  } else if (state.page === "waiting") {
    const next = ROUND_INFO[state.next_round];
    body = (
      <div className={styles.split}>
        <div className={styles.center}>
          <p className="label">{next ? `NEXT · ROUND ${state.next_round}` : "NEXT"}</p>
          <Barber as="h1" size="clamp(66px, 8vw, 160px)">
            {next ? next.name : "RESULTS"}
          </Barber>
          {next && <p className="heading">{next.rules}</p>}
        </div>
        {ranking("RANKING")}
      </div>
    );
  } else if (state.page === "results" || state.projector_results) {
    const top = data?.board.slice(0, 3) ?? [];
    body = (
      <div className={styles.split}>
        <div className={styles.podium}>
          <Barber as="h1" size="clamp(66px, 7vw, 140px)">
            WINNERS
          </Barber>
          {top.map((t, i) => (
            <div key={t.number} className={i === 0 ? `paper ${styles.place}` : styles.place}>
              <span className={styles.rank}>
                <Barber size={i === 0 ? 120 : 88}>{`#${i + 1}`}</Barber>
              </span>
              <div>
                <p className={styles.huge}>{t.name.toUpperCase()}</p>
                <p className="heading">{t.total} PTS</p>
              </div>
            </div>
          ))}
        </div>
        {ranking("FINAL RANKING · R1 + R2 + R3")}
      </div>
    );
  } else if (state.page === "round3" && data?.solution) {
    body = (
      <div className={styles.split}>
        <div className={`paper ${styles.panel}`}>
          <Barber as="h1" size={88}>
            THE REVEAL
          </Barber>
          {data.solution.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
        {ranking("FINAL RANKING · R1 + R2 + R3")}
      </div>
    );
  } else {
    // Round pages: big round name (and Round 2 phase), Round 3 live feed, ranking.
    body = (
      <div className={styles.split}>
        <div className={styles.center}>
          <p className="label">{page.round}</p>
          <Barber as="h1" size="clamp(66px, 8vw, 160px)">
            {state.page === "round2" ? `FORTRESS\n${R2_PHASE[state.r2_phase]}` : ROUND_INFO[Number(state.page.slice(-1))]?.name ?? page.label}
          </Barber>
          {state.page === "round3" && (data?.feed.length ?? 0) > 0 && (
            <ul className={styles.feed} aria-label="Live feed">
              {data!.feed.map((f, i) => (
                <li key={i}>{f.text}</li>
              ))}
            </ul>
          )}
        </div>
        {ranking(state.page === "round3" ? "RANKING · R1 + R2 · R3 AT THE REVEAL" : "LIVE RANKING")}
      </div>
    );
  }

  return (
    <div className={`ink ${styles.screen}`}>
      <header className={styles.bar}>
        <span>CYBER BREACH</span>
        <span>{page.round}</span>
        {show && <Timer ms={ms} running={running} size={88} urgentMode="paper" />}
      </header>
      {state.broadcast && (
        <p className={`paper ${styles.broadcast}`} role="alert">
          {state.broadcast}
        </p>
      )}
      {state.paused && <p className={styles.huge}>PAUSED</p>}
      <main className={styles.main}>{body}</main>
    </div>
  );
}

// Which clock the room should see: the round's own clock in Rounds 2 and 3, the host timer elsewhere.
function clockFor(s: GameState, now: number | null) {
  if (s.page === "round2" && s.r2_phase !== "idle") {
    const ms = Math.max(0, s.r2_duration_ms - r2Elapsed(s, now));
    return { ms, running: !!s.r2_since && ms > 0, show: true };
  }
  if (s.page === "round3" && s.r3_phase === "running") {
    const ms = Math.max(0, s.r3_duration_ms - r3Elapsed(s, now));
    return { ms, running: !!s.r3_since && ms > 0, show: true };
  }
  const ms = remainingMs(s, now);
  const running = !!s.timer_ends_at;
  return { ms, running, show: s.page !== "landing" && s.page !== "results" && (running || ms !== s.timer_duration_ms) };
}
