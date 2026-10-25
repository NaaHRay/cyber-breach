import styles from "./Board.module.css";

export type BoardItem = { number: number; name: string; total: number; note?: string };

// Live ranking list. The viewing team's row is inverted.
export function Board({ rows, mine, title = "LIVE RANKING" }: { rows: BoardItem[]; mine?: number; title?: string }) {
  return (
    <section className={styles.board} aria-label="Live ranking">
      <p className="label">{title}</p>
      <ol>
        {rows.map((t, i) => (
          <li key={t.number} className={t.number === mine ? styles.me : undefined}>
            <span>{i + 1}</span>
            <span className={styles.name}>{t.name.toUpperCase()}</span>
            <span className="label">{t.note}</span>
            <span>{t.total}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
