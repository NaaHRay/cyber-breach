"use client";

import { Barber } from "@/components/Barber";
import type { Me } from "@/app/api/round1/route";
import { Board } from "@/components/Board";
import type { Team } from "@/lib/team";
import { useBoard } from "@/lib/use-board";
import { usePlay } from "@/lib/use-play";
import { finalRows } from "./Round3";
import styles from "./Results.module.css";

// Final ranking on each team's own screen, with their place up top.
export function Results({ team }: { team: Team }) {
  const data = useBoard("results");
  const r1 = usePlay<{ me: Me }>("/api/round1", "results").data?.me;
  if (!data) return <p className="label" role="status">LOADING RESULTS…</p>;
  const i = data.board.findIndex((r) => r.number === team.number);
  const me = data.board[i];

  return (
    <div className={styles.wrap}>
      <section className={styles.hero}>
        <p className="label">FINAL RESULTS</p>
        {me ? (
          <>
            <Barber as="h1" size="clamp(88px, 18vw, 220px)">
              {`#${i + 1}`}
            </Barber>
            <p className="heading">
              {team.name.toUpperCase()} · {me.total} PTS
            </p>
            <p className="label">
              R1 {me.r1} · R2 {me.r2} · R3 {me.r3 ?? 0}
            </p>
            {r1 && (
              <ol className={styles.levels} aria-label="Round 1 levels">
                {r1.levels.map((l) => (
                  <li key={l.level} className="label">
                    L{l.level} · {l.points}
                    {l.status === "solved" && l.cluePrice > 0 && l.clue ? ` · −${l.cluePrice} CLUE` : ""}
                  </li>
                ))}
              </ol>
            )}
          </>
        ) : (
          <Barber as="h1" size="clamp(44px, 9vw, 120px)">
            RESULTS
          </Barber>
        )}
      </section>
      <Board rows={finalRows(data.board)} mine={team.number} title="FINAL RANKING · R1 + R2 + R3" />
    </div>
  );
}
