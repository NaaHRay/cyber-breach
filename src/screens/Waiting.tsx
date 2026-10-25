"use client";

import { Barber } from "@/components/Barber";
import { Timer } from "@/components/Timer";
import { ROUND_INFO } from "@/lib/game";
import styles from "./Waiting.module.css";

type Props = {
  teamName: string;
  nextRound: number;
  ms: number;
  running: boolean;
  started: boolean; // timer has been started at least once (running, or paused part-way)
};

// Ink mode. Big countdown once the host starts the timer, otherwise WAITING FOR THE HOST.
export function Waiting({ teamName, nextRound, ms, running, started }: Props) {
  const next = ROUND_INFO[nextRound];

  return (
    <div className={styles.wrap}>
      <section className={styles.hero} aria-live="polite">
        {started ? (
          <>
            <p className="label">{next ? `ROUND ${nextRound} STARTS IN` : "RESULTS IN"}</p>
            <Timer ms={ms} running={running} size="clamp(88px, 22vw, 260px)" urgentMode="paper" />
            {!running && <p className="label">PAUSED</p>}
          </>
        ) : (
          <Barber as="h1" size="clamp(44px, 9vw, 120px)" className={styles.waitingTitle}>
            {"WAITING FOR\nTHE HOST"}
          </Barber>
        )}
      </section>

      <p className="heading">{teamName.toUpperCase()}</p>

      <section className={styles.next}>
        {next ? (
          <>
            <p className="label">NEXT · ROUND {nextRound}</p>
            <Barber as="h2" size={44}>
              {next.name}
            </Barber>
            <p className={styles.rules}>{next.rules}</p>
          </>
        ) : (
          <Barber as="h2" size={44}>
            RESULTS NEXT
          </Barber>
        )}
      </section>
    </div>
  );
}
