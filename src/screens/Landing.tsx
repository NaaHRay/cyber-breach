import { Barber } from "@/components/Barber";
import styles from "./Landing.module.css";

const ROUNDS = [
  ["1", "DECODE"],
  ["2", "FORTRESS"],
  ["3", "THE MOLE"],
] as const;

// Full-screen Ink. No buttons: the admin moves everyone on.
export function Landing({ status }: { status: string }) {
  return (
    <div className={`ink ${styles.landing}`}>
      <div className={`bold ${styles.titleBand}`}>
        {/* 14vw keeps "BREACH" inside a 390px phone; 66px+ from ~470px wide up. */}
        <Barber as="h1" size="clamp(44px, 14vw, 240px)" className={styles.title}>
          {"CYBER\nBREACH"}
        </Barber>
      </div>

      <ol className={styles.rounds} aria-label="Rounds">
        {ROUNDS.map(([n, name]) => (
          <li key={n} className={`paper ${styles.round}`}>
            <Barber size="clamp(44px, 3.5vw, 66px)">{n}</Barber>
            <span className={styles.roundName}>{name}</span>
          </li>
        ))}
      </ol>

      <p className={`label ${styles.status}`} role="status">
        {status}
      </p>
    </div>
  );
}
