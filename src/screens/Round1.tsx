"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { BoardRow, Me } from "@/app/api/round1/route";
import { Barber } from "@/components/Barber";
import { Board } from "@/components/Board";
import { Shell } from "@/components/Shell";
import { Timer } from "@/components/Timer";
import type { Team } from "@/lib/team";
import type { Link } from "@/lib/use-game-state";
import { usePlay } from "@/lib/use-play";
import styles from "./Round1.module.css";

type Data = { me: Me; board: BoardRow[] };

type Props = {
  team: Team;
  link: Link;
  startedAt: string | null;
  now: number | null;
  notice: ReactNode; // broadcast / paused banners from the page
};

export function Round1({ team, link, startedAt, now, notice }: Props) {
  const { data, send } = usePlay<Data>("/api/round1", startedAt);
  const me = data?.me;
  const open = me?.levels.find((l) => l.status === "open");
  const left = open?.closeAt ? Math.max(0, open.closeAt - (now ?? open.closeAt)) : 0;
  const expired = !!open && now !== null && left === 0;

  // The level clock hit zero: ask the server for the next level straight away.
  useEffect(() => {
    if (expired) queueMicrotask(send);
  }, [expired, send]);

  const shell = (children: ReactNode) => (
    <Shell
      round="ROUND 1 · DECODE"
      timer={open && <Timer ms={left} running />}
      score={me?.started ? `${me.total} PTS` : undefined}
      team={team.name}
      members={team.members.length}
      link={link}
    >
      {notice}
      {children}
    </Shell>
  );

  if (!me) return shell(<p className="label" role="status">LOADING ROUND 1…</p>);

  if (!me.started) {
    return shell(
      <div className={styles.intro}>
        <p className="label">ROUND 1 · 4 NOTES · 40 MIN</p>
        <Barber as="h1" size="clamp(44px, 9vw, 120px)">
          DECODE
        </Barber>
        <p className={styles.story}>{STORY}</p>
        <p className="label" role="status">
          WAITING FOR THE HOST TO START
        </p>
      </div>,
    );
  }

  return shell(
    <div className={styles.layout}>
      <div className={styles.play}>
        <Levels me={me} />
        {open ? (
          <LevelPanel key={open.level} level={open} left={left} send={send} />
        ) : (
          <Done me={me} />
        )}
        <Solved me={me} />
      </div>
      <Board rows={boardRows(data?.board ?? [])} mine={team.number} />
    </div>,
  );
}

const STORY =
  "Zentra is a tech company with a secret: it has been selling its customers' private data. Sparrow, an employee on the seventh floor, found out and thinks the public should know, so Sparrow plans to tell the world at noon. But a mole inside Zentra leaked Sparrow's name to stop them before then. Sparrow can't send emails, so they leave you coded notes. Decode all four to learn what happened that night.";

const STATUS_TEXT = { solved: "✓ SOLVED", open: "▶ NOW", timeout: "× TIME UP", locked: "LOCKED" } as const;

function Levels({ me }: { me: Me }) {
  return (
    <ol className={styles.levels} aria-label="Levels">
      {me.levels.map((l) => (
        <li
          key={l.level}
          className={l.status === "solved" ? "state-solved" : l.status === "locked" ? "state-locked" : l.status === "open" ? styles.now : styles.missed}
          aria-current={l.status === "open" ? "step" : undefined}
        >
          <span className="label">LEVEL {l.level} · {l.minutes} MIN</span>
          <span>{STATUS_TEXT[l.status]}</span>
          {l.status === "solved" && <span className="label">+{l.points}</span>}
        </li>
      ))}
    </ol>
  );
}

type Send = (extra?: object) => Promise<{ error?: string; correct?: boolean }>;

function LevelPanel({ level, left, send }: { level: Me["levels"][number]; left: number; send: Send }) {
  const [answer, setAnswer] = useState("");
  const [clue, setClue] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [shake, setShake] = useState(false);
  const [error, setError] = useState<string>();

  return (
    <section className={styles.panel} aria-label={`Level ${level.level}`}>
      <div className={styles.panelHead}>
        <Barber as="h1" size={66}>
          {`LEVEL ${level.level}`}
        </Barber>
        <Timer ms={left} running size={66} />
      </div>

      <p className={`ink ${styles.cipher}`} aria-label="Coded note">
        {level.cipher}
      </p>

      <form
        className={styles.answer}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await send({ level: level.level, answer });
          setBusy(false);
          setError(r.error);
          setWrong(r.correct === false);
          setShake(r.correct === false);
        }}
      >
        <label className="label" htmlFor="r1-answer">
          YOUR DECODED NOTE
        </label>
        <input
          id="r1-answer"
          className={`input ${shake ? "state-wrong" : ""}`}
          onAnimationEnd={() => setShake(false)}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={300}
          aria-describedby="r1-feedback"
        />
        <div className={styles.actions}>
          <button className="btn" disabled={busy || !answer.trim()}>
            {busy ? "CHECKING…" : "SUBMIT"}
          </button>
          <button type="button" className="btn" disabled={clue} onClick={() => setClue(true)}>
            {clue ? "CLUE SHOWN" : "CLUE · FREE"}
          </button>
        </div>
        <p id="r1-feedback" role="alert" className="label">
          {error ?? (wrong ? "TRY AGAIN · WRONG ANSWERS COST NOTHING" : "")}
        </p>
      </form>

      {clue && (
        <p className={styles.clue}>
          <span className="label">CLUE · </span>
          {level.clue}
        </p>
      )}
    </section>
  );
}

function Done({ me }: { me: Me }) {
  return (
    <section className={styles.panel} aria-live="polite">
      <p className="label">ALL FOUR NOTES CLOSED</p>
      <Barber as="h1" size="clamp(44px, 8vw, 100px)">
        {"ROUND\nCOMPLETE"}
      </Barber>
      <p className="heading">
        {me.total} PTS · RANK {me.rank}
      </p>
    </section>
  );
}

// Notes this team has decoded so far (and missed ones once the round is over for everyone).
function Solved({ me }: { me: Me }) {
  const shown = me.levels.filter((l) => l.answer);
  if (!shown.length) return null;
  return (
    <section className={styles.notes} aria-label="Decoded notes">
      <p className="label">SPARROW&apos;S NOTES</p>
      <ol>
        {shown.map((l) => (
          <li key={l.level}>
            <span className="label">{l.level} · </span>
            {l.answer}
          </li>
        ))}
      </ol>
    </section>
  );
}

export const boardRows = (board: BoardRow[]) =>
  board.map((t) => ({ ...t, note: t.finished ? "DONE" : t.level ? `L${t.level}` : "" }));
