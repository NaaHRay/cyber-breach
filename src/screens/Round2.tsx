"use client";

import { useState, type ReactNode } from "react";
import type { R2Me, TotalRow } from "@/app/api/round2/route";
import { Barber } from "@/components/Barber";
import { Board } from "@/components/Board";
import { Shell } from "@/components/Shell";
import { Timer } from "@/components/Timer";
import { formatClock, r2Elapsed, type GameState } from "@/lib/game";
import { normalizeAnswer } from "@/lib/round1";
import { applyStep, encode, STEP_HELP, STEP_LABEL, STEPS, type Step } from "@/lib/round2";
import type { Team } from "@/lib/team";
import type { Link } from "@/lib/use-game-state";
import { usePlay } from "@/lib/use-play";
import styles from "./Round2.module.css";

type Data = { me: R2Me; board: TotalRow[] };
type Send = (extra?: object) => Promise<{ error?: string; correct?: boolean }>;

const PHASE_TEXT = { idle: "", build: "BUILD", crack: "CRACK", wrapup: "WRAP-UP" } as const;

export const totalRows = (board: TotalRow[]) => board.map((t) => ({ ...t, note: `R1 ${t.r1} · R2 ${t.r2}` }));

type Props = { team: Team; link: Link; state: GameState; now: number | null; notice: ReactNode };

export function Round2({ team, link, state, now, notice }: Props) {
  const phase = state.r2_phase;
  const { data, send } = usePlay<Data>("/api/round2", phase);
  const me = data?.me;
  const left = Math.max(0, state.r2_duration_ms - r2Elapsed(state, now));
  const running = !!state.r2_since && left > 0;
  const clock = phase !== "idle" && <Timer ms={left} running={running} />;

  const shell = (children: ReactNode) => (
    <Shell
      round={`ROUND 2 · ${PHASE_TEXT[phase] || "FORTRESS"}`}
      timer={clock}
      score={me && (phase === "crack" || phase === "wrapup") ? `R2 ${me.r2} PTS` : undefined}
      team={team.name}
      members={team.members.length}
      link={link}
    >
      {notice}
      {children}
    </Shell>
  );
  const board = data && <Board rows={totalRows(data.board)} mine={team.number} title="LIVE RANKING · R1 + R2" />;

  if (phase === "idle") return shell(<Intro />);
  if (!me) return shell(<p className="label" role="status">LOADING ROUND 2…</p>);
  if (!me.inRound || (phase !== "build" && !me.inLoop)) {
    return shell(
      <div className={styles.center}>
        <Barber as="h1" size="clamp(44px, 8vw, 100px)">
          {"NOT IN\nROUND 2"}
        </Barber>
        <p>{me.inRound ? "The host took your team out of the crack loop." : "Your team joined after Round 2 started."} Please see the host.</p>
        {board}
      </div>,
    );
  }

  if (phase === "build") {
    const allLocked = me.own.every((f) => f.locked);
    return shell(
      <div className={styles.stack}>
        <div className={styles.head}>
          <div>
            <p className="label">BUILD · HIDE YOUR TWO LINES</p>
            <Barber as="h1" size="clamp(44px, 6vw, 66px)">
              {allLocked ? "FORTRESS LOCKED" : "BUILD"}
            </Barber>
          </div>
          <Timer ms={left} running={running} size={66} />
        </div>
        {allLocked && <p>Both fortresses are locked. Your rivals are revealed when Crack starts.</p>}
        <div className={styles.pair}>
          {me.own.map((f) =>
            f.locked ? (
              <section key={f.side} className={styles.card} aria-label={`Fortress ${f.side}`}>
                <p className="label">
                  FORTRESS {f.side} · ✓ LOCKED · {f.steps?.map((s) => STEP_LABEL[s]).join(" → ")}
                </p>
                <p className={`ink ${styles.cipher}`}>{f.ciphertext}</p>
                <p className="label">LINE · {f.line}</p>
              </section>
            ) : (
              <Builder key={f.side} side={f.side} line={f.line} send={send} disabled={left === 0} />
            ),
          )}
        </div>
      </div>,
    );
  }

  const wrap = phase === "wrapup";
  return shell(
    <div className={styles.layout}>
      <div className={styles.stack}>
        <div className={styles.head}>
          <div>
            <p className="label">{wrap ? "ROUND 2 IS OVER" : "CRACK · BREAK BOTH RIVAL FORTRESSES"}</p>
            <Barber as="h1" size="clamp(44px, 6vw, 66px)">
              {wrap ? "WRAP-UP" : "CRACK"}
            </Barber>
          </div>
          <Timer ms={left} running={running} size={66} />
        </div>
        {me.targets.map((t, i) => (
          <TargetPanel key={t.id} n={i + 1} target={t} send={send} over={wrap || left === 0} />
        ))}
      </div>
      <aside className={styles.stack}>
        <section className={styles.card} aria-label="Your fortresses">
          <p className="label">YOUR FORTRESSES · {wrap ? "FINAL" : "HIDER POINTS SO FAR"}</p>
          {me.own.map((f) => (
            <div key={f.side} className={f.cracked_ms !== null ? `state-solved ${styles.status}` : styles.status}>
              <span>
                {f.side} · {f.cracked_ms !== null ? `CRACKED AT ${formatClock(f.cracked_ms)}` : "NOT CRACKED"}
              </span>
              <span>{f.points ?? 0} PTS</span>
            </div>
          ))}
          <p className="heading">
            R2 {me.r2} · TOTAL {me.total} · RANK {me.rank}
          </p>
        </section>
        {board}
      </aside>
    </div>,
  );
}

function Intro() {
  return (
    <div className={styles.center}>
      <p className="label">ROUND 2 · 2 FORTRESSES EACH · 45 MIN</p>
      <Barber as="h1" size="clamp(44px, 9vw, 120px)">
        FORTRESS
      </Barber>
      <ol className={styles.rules}>
        <li>BUILD · 10 MIN · You get two secret lines. Hide each with 1 or 2 steps, then lock it.</li>
        <li>CRACK · 27 MIN · Break two rival fortresses. Faster = more points.</li>
        <li>Every minute your own fortresses survive earns you points as the hider.</li>
      </ol>
      <p className="label" role="status">
        WAITING FOR THE HOST TO START
      </p>
    </div>
  );
}

function StepButtons({ onPick, disabled }: { onPick: (s: Step) => void; disabled?: (s: Step) => boolean }) {
  return (
    <div className={styles.steps}>
      {STEPS.map((s) => (
        <button key={s} type="button" className="btn" disabled={disabled?.(s)} onClick={() => onPick(s)} title={STEP_HELP[s]}>
          {STEP_LABEL[s]}
          <span className="label">{STEP_HELP[s]}</span>
        </button>
      ))}
    </div>
  );
}

function Builder({ side, line, send, disabled }: { side: "A" | "B"; line: string; send: Send; disabled: boolean }) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const cipher = encode(line, steps);
  const unchanged = steps.length > 0 && normalizeAnswer(cipher) === normalizeAnswer(line);

  return (
    <section className={styles.card} aria-label={`Fortress ${side}`}>
      <p className="label">FORTRESS {side} · YOUR SECRET LINE</p>
      <p className="heading">{line}</p>
      <p className="label">
        PICK 1 OR 2 STEPS · {steps.length ? steps.map((s) => STEP_LABEL[s]).join(" → ") : "NONE YET"}
      </p>
      <StepButtons
        onPick={(s) => {
          setSteps((xs) => [...xs, s]);
          setConfirm(false);
        }}
        disabled={(s) => disabled || steps.length >= 2 || steps.includes(s)}
      />
      <p className={`ink ${styles.cipher}`} aria-label="Ciphertext preview" aria-live="polite">
        {steps.length ? cipher : "…"}
      </p>
      {unchanged && <p className="state-wrong" style={{ padding: "4px 12px" }}>THAT LEAVES THE LINE UNCHANGED · PICK OTHER STEPS</p>}
      {steps.length === 1 && steps[0] === "reverse_words" && <p className="label">⚠ WEAK · THE WORDS STAY READABLE</p>}
      <div className={styles.actions}>
        <button type="button" className="btn" disabled={!steps.length || busy} onClick={() => (setSteps([]), setConfirm(false))}>
          CLEAR
        </button>
        {confirm ? (
          <>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const r = await send({ action: "lock", side, steps });
                setBusy(false);
                setError(r.error);
                setConfirm(false);
              }}
            >
              {busy ? "LOCKING…" : "YES · LOCK IT"}
            </button>
            <button type="button" className="btn" onClick={() => setConfirm(false)}>
              NOT YET
            </button>
          </>
        ) : (
          <button type="button" className="btn" disabled={disabled || !steps.length || unchanged} onClick={() => setConfirm(true)}>
            LOCK FORTRESS {side}
          </button>
        )}
      </div>
      <p className="label" role="alert">
        {error ?? (confirm ? "LOCKING IS FINAL · NOTHING CAN BE CHANGED AFTER" : "")}
      </p>
    </section>
  );
}

function TargetPanel({ n, target: t, send, over }: { n: number; target: R2Me["targets"][number]; send: Send; over: boolean }) {
  const [bench, setBench] = useState<{ text: string; step: Step | null }[]>([{ text: t.ciphertext, step: null }]);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [shake, setShake] = useState(false);
  const [error, setError] = useState<string>();
  const solved = t.solved_ms !== null;
  const current = bench.at(-1)!.text;

  return (
    <section className={styles.card} aria-label={`Target ${n}`}>
      <div className={styles.row}>
        <p className="label">TARGET {n} · FORTRESS {t.side}</p>
        <p className={solved ? `state-solved ${styles.tag}` : styles.tag}>
          {solved ? `✓ SOLVED AT ${formatClock(t.solved_ms!)} · +${t.points}` : over ? "× NOT SOLVED" : "▶ OPEN"}
        </p>
      </div>
      <p className={`ink ${styles.cipher}`} aria-label="Ciphertext">
        {t.ciphertext}
      </p>

      {t.answer && (
        <p className="heading">
          <span className="label">LINE · </span>
          {t.answer}
          {t.steps && <span className="label"> · HIDDEN WITH {t.steps.map((s) => STEP_LABEL[s]).join(" → ")}</span>}
        </p>
      )}

      {!solved && !over && (
        <>
          <p className="label">
            WORKBENCH · {bench.length > 1 ? bench.slice(1).map((b) => STEP_LABEL[b.step!]).join(" → ") : "APPLY STEPS TO THE CIPHERTEXT"}
          </p>
          <StepButtons onPick={(s) => setBench((b) => [...b, { text: applyStep(s, b.at(-1)!.text), step: s }])} />
          <p className={styles.bench} aria-live="polite">
            {current}
          </p>
          <div className={styles.actions}>
            <button type="button" className="btn" disabled={bench.length < 2} onClick={() => setBench((b) => b.slice(0, -1))}>
              UNDO
            </button>
            <button type="button" className="btn" disabled={bench.length < 2} onClick={() => setBench((b) => b.slice(0, 1))}>
              RESET
            </button>
            <button type="button" className="btn" onClick={() => setAnswer(current)}>
              USE AS ANSWER ↓
            </button>
          </div>

          <form
            className={styles.answer}
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const r = await send({ action: "answer", id: t.id, answer });
              setBusy(false);
              setError(r.error);
              setWrong(r.correct === false);
              setShake(r.correct === false);
            }}
          >
            <label className="label" htmlFor={`r2-answer-${t.id}`}>
              THE HIDDEN LINE
            </label>
            <input
              id={`r2-answer-${t.id}`}
              className={`input ${shake ? "state-wrong" : ""}`}
              onAnimationEnd={() => setShake(false)}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={300}
            />
            <div className={styles.actions}>
              <button className="btn" disabled={busy || !answer.trim()}>
                {busy ? "CHECKING…" : "SUBMIT"}
              </button>
              <button
                type="button"
                className="btn"
                disabled={t.clues.length >= 2}
                onClick={async () => setError((await send({ action: "clue", id: t.id })).error)}
              >
                {t.clues.length >= 2 ? "NO MORE CLUES" : `CLUE ${t.clues.length + 1} · FREE`}
              </button>
            </div>
            <p role="alert" className="label">
              {error ?? (wrong ? "TRY AGAIN · WRONG ANSWERS COST NOTHING" : "")}
            </p>
          </form>
        </>
      )}

      {t.clues.map((c, i) => (
        <p key={i} className={styles.clue}>
          <span className="label">CLUE {i + 1} · </span>
          {c}
        </p>
      ))}
    </section>
  );
}
