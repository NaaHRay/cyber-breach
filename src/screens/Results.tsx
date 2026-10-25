"use client";

import { Barber } from "@/components/Barber";
import { Board } from "@/components/Board";
import type { Team } from "@/lib/team";
import { useBoard } from "@/lib/use-board";
import { finalRows } from "./Round3";
import styles from "./Results.module.css";

// Final ranking on each team's own screen, with their place up top.
export function Results({ team }: { team: Team }) {
  const data = useBoard("results");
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
