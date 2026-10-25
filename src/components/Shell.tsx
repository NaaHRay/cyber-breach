import type { ReactNode } from "react";
import type { Link } from "@/lib/use-game-state";
import styles from "./Shell.module.css";

export const LINK_TEXT: Record<Link, string> = {
  connecting: "○ CONNECTING",
  live: "● LIVE",
  offline: "◌ RECONNECTING",
  unconfigured: "× NOT CONNECTED",
};

type Props = {
  round: string;
  timer?: ReactNode;
  score?: ReactNode;
  team?: string;
  members?: number;
  link: Link;
  mode?: "paper" | "ink";
  children: ReactNode;
};

// Shared player frame: header (title, round, timer, score), content, footer (team, link state).
export function Shell({ round, timer, score, team, members, link, mode = "paper", children }: Props) {
  return (
    <div className={`${mode} ${styles.shell}`}>
      <header className={styles.bar}>
        <span className={styles.title}>CYBER BREACH</span>
        <span>{round}</span>
        <span className={styles.timer}>{timer}</span>
        <span>{score ?? "SCORE"}</span>
      </header>
      <main className={styles.content}>{children}</main>
      <footer className={styles.bar}>
        <span>{team ? `${team.toUpperCase()} · ${members ?? 0} ${members === 1 ? "MEMBER" : "MEMBERS"}` : "NO TEAM"}</span>
        <span className={styles.link} role="status">
          {LINK_TEXT[link]}
        </span>
      </footer>
    </div>
  );
}
