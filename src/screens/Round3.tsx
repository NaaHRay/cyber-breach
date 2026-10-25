"use client";

import { useState, type ReactNode } from "react";
import type { FinalRow, R3Me } from "@/app/api/round3/route";
import { Barber } from "@/components/Barber";
import { Board } from "@/components/Board";
import { Shell } from "@/components/Shell";
import { Timer } from "@/components/Timer";
import { formatClock, r3Elapsed, type GameState } from "@/lib/game";
import { BUFFS, MAX_STAKE, SUSPECTS, type BuffKey, type EvidenceKey, type Suspect } from "@/lib/round3";
import type { Team } from "@/lib/team";
import type { Link } from "@/lib/use-game-state";
import { usePlay } from "@/lib/use-play";
import styles from "./Round3.module.css";

type Send = (extra?: object) => Promise<{ error?: string }>;

const CASE_FILE =
  "Zentra, the night of the leak. Five people had access to Sparrow's file. Sometime after midnight, one of them sold Sparrow's name to an outside client. From Round 1 you already know the leak used a borrowed card at 2:10 AM. You have 150 credits to buy evidence. Some of it is misleading. You get ONE accusation.";
const QUESTIONS = [
  "Whose card opened the seventh-floor door at 2:10 AM?",
  "Was that person really in the building?",
  "Who was inside the building at 2:10 AM?",
  "Which of those people could actually have reached the seventh floor?",
];
const suspectName = (k: string) => SUSPECTS.find((s) => s.key === k)?.name ?? k;

export const finalRows = (board: FinalRow[]) =>
  board.map((t) => ({ ...t, note: `R1 ${t.r1} · R2 ${t.r2}${t.r3 === null ? "" : ` · R3 ${t.r3}`}` }));

type Props = { team: Team; link: Link; state: GameState; now: number | null; notice: ReactNode };

export function Round3({ team, link, state, now, notice }: Props) {
  const phase = state.r3_phase;
  const { data, send } = usePlay<{ me: R3Me }>("/api/round3", phase);
  const me = data?.me;
  const elapsed = r3Elapsed(state, now);
  const left = Math.max(0, state.r3_duration_ms - elapsed);
  const running = !!state.r3_since && left > 0;

  const shell = (children: ReactNode) => (
    <Shell
      round="ROUND 3 · THE MOLE"
      timer={phase === "running" && <Timer ms={left} running={running} />}
      score={me && phase !== "idle" ? `${me.credits} CREDITS` : undefined}
      team={team.name}
      members={team.members.length}
      link={link}
    >
      {notice}
      {children}
    </Shell>
  );

  if (phase === "idle") {
    return shell(
      <div className={styles.center}>
        <p className="label">ROUND 3 · 35 MIN</p>
        <Barber as="h1" size="clamp(44px, 9vw, 120px)">
          THE MOLE
        </Barber>
        <p className={styles.caseText}>{CASE_FILE}</p>
        <Suspects />
        <p className="label" role="status">
          WAITING FOR THE HOST TO START
        </p>
      </div>,
    );
  }
  if (!me) return shell(<p className="label" role="status">LOADING ROUND 3…</p>);

  const board = <Board rows={finalRows(me.board)} mine={team.number} title={me.reveal ? "FINAL RANKING · R1 + R2 + R3" : "RANKING · R1 + R2 (R3 AT THE REVEAL)"} />;

  if (me.reveal) {
    const s = me.reveal.score;
    return shell(
      <div className={styles.layout}>
        <div className={styles.stack}>
          <Barber as="h1" size="clamp(44px, 7vw, 88px)">
            THE REVEAL
          </Barber>
          <section className={`ink ${styles.panel}`} aria-label="Solution">
            {me.reveal.solution.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </section>
          <section className={styles.card} aria-label="Your Round 3 score">
            <p className="label">YOUR ROUND 3</p>
            <p className={s.correct ? `state-solved ${styles.result}` : styles.result}>
              {me.accusations.length
                ? `${s.correct ? "✓" : "×"} YOU ACCUSED ${suspectName(me.accusations.at(-1)!.suspect).toUpperCase()}`
                : "× NO ACCUSATION"}
            </p>
            <ul className={styles.breakdown}>
              <li>Accusation <span>{s.accusation}</span></li>
              <li>Reasoning <span>{s.reasoning}</span></li>
              <li>Evidence <span>{s.evidence}</span></li>
              <li>Stake <span>{s.stake > 0 ? `+${s.stake}` : s.stake}</span></li>
              <li>Credits left <span>{s.credits}</span></li>
              <li className="heading">Round 3 <span>{s.total}</span></li>
            </ul>
          </section>
        </div>
        <aside className={styles.stack}>{board}</aside>
      </div>,
    );
  }

  const frozenFor = Math.max(0, me.frozenUntil - elapsed);
  const closed = left === 0;

  return shell(
    <div className={styles.layout}>
      <div className={styles.stack}>
        <details className={styles.card} open={me.notebook.length === 0}>
          <summary className="label">CASE FILE</summary>
          <p>{CASE_FILE}</p>
        </details>
        <Suspects />
        <section className={styles.card} aria-label="Notebook">
          <p className="label">NOTEBOOK · GUIDE ONLY, NOT SCORED</p>
          <ol className={styles.questions}>
            {QUESTIONS.map((q) => (
              <li key={q}>{q}</li>
            ))}
            <li className="heading">Who is the mole?</li>
          </ol>
          {me.notebook.length === 0 && <p className="label">BUY EVIDENCE FROM THE SHOP · IT APPEARS HERE</p>}
          {me.notebook.map((n) => (
            <div key={n.key}>
              <p className="label">{n.name.toUpperCase()}</p>
              <pre className={`ink ${styles.doc}`}>{n.doc}</pre>
            </div>
          ))}
        </section>
        {me.status === "locked" ? (
          <section className={`state-solved ${styles.card}`} aria-live="polite">
            <p className="heading">✓ ACCUSATION IN</p>
            {me.accusations.map((a) => (
              <p key={a.attempt}>
                {a.attempt === 2 ? "Second accusation" : "You accused"}: {suspectName(a.suspect).toUpperCase()} at {formatClock(a.t)} · stake {a.stake}
              </p>
            ))}
            <p>Results at the reveal.</p>
          </section>
        ) : (
          <Accuse me={me} send={send} closed={closed} />
        )}
      </div>

      <aside className={styles.stack}>
        <section className={styles.card} aria-label="Credits">
          <p className="label">CREDITS</p>
          <Barber size={66}>{String(me.credits)}</Barber>
          <p className="label">
            {me.shields ? `${me.shields} SHIELD${me.shields > 1 ? "S" : ""}` : "NO SHIELD"} · {me.second ? "SECOND CHANCE ✓" : "NO SECOND CHANCE"}
          </p>
          {frozenFor > 0 && (
            <p className="state-wrong" role="alert" style={{ padding: "4px 12px" }}>
              FROZEN · SHOP LOCKED FOR {formatClock(frozenFor)}
            </p>
          )}
        </section>
        <Shop me={me} send={send} disabled={closed || frozenFor > 0 || me.status === "locked"} />
        {me.spies.length > 0 && (
          <section className={styles.card} aria-label="Spy reports">
            <p className="label">SPY REPORTS</p>
            {me.spies.map((sp, i) => (
              <p key={i}>
                <span className="label">{formatClock(sp.t)} · </span>
                {sp.team.toUpperCase()}: {sp.owned.length ? sp.owned.join(", ") : "no evidence"}
                {sp.shields ? ` · ${sp.shields} shield` : ""}
                {sp.second ? " · second chance" : ""}
              </p>
            ))}
          </section>
        )}
        <section className={styles.card} aria-label="Live feed">
          <p className="label">LIVE FEED</p>
          <ul className={styles.feed}>
            {me.feed.length === 0 && <li className="label">NOTHING YET</li>}
            {me.feed.map((f, i) => (
              <li key={i}>
                <span className="label">{formatClock(f.t)} </span>
                {f.text}
              </li>
            ))}
          </ul>
        </section>
        {board}
      </aside>
    </div>,
  );
}

function Suspects() {
  return (
    <ul className={styles.suspects} aria-label="Suspects">
      {SUSPECTS.map((s) => (
        <li key={s.key}>
          <span className="heading">{s.name.toUpperCase()}</span>
          <span className="label">{s.role}</span>
        </li>
      ))}
    </ul>
  );
}

function Shop({ me, send, disabled }: { me: R3Me; send: Send; disabled: boolean }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [targets, setTargets] = useState<Partial<Record<BuffKey, string>>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();

  const buy = async (id: string, body: object) => {
    if (confirm !== id) return setConfirm(id);
    setBusy(true);
    const r = await send(body);
    setBusy(false);
    setConfirm(null);
    setMsg(r.error);
  };

  return (
    <section className={styles.card} aria-label="Shop">
      <p className="label">EVIDENCE · PRICES RISE AS TEAMS BUY</p>
      <ul className={styles.shop}>
        {me.shop.map((e) => (
          <li key={e.key}>
            <span>{e.name.toUpperCase()}</span>
            {e.owned ? (
              <span className="label">✓ IN NOTEBOOK</span>
            ) : (
              <button
                className="btn"
                disabled={disabled || busy || me.credits < e.price}
                onClick={() => buy(e.key, { action: "buy", item: e.key })}
              >
                {confirm === e.key ? `CONFIRM −${e.price}` : `BUY ${e.price}`}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="label">BUFFS</p>
      <ul className={styles.shop}>
        {BUFFS.map((b) => {
          const target = targets[b.key] ?? "";
          const owned = b.key === "second" && me.second;
          return (
            <li key={b.key} className={styles.buff}>
              <span>
                {b.name.toUpperCase()}
                <span className="label"> · {b.help}</span>
              </span>
              <span className={styles.buyRow}>
                {b.targeted && (
                  <select
                    className="input"
                    value={target}
                    aria-label={`${b.name} target`}
                    onChange={(e) => setTargets((t) => ({ ...t, [b.key]: e.target.value }))}
                  >
                    <option value="">RIVAL…</option>
                    {me.rivals.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.number} · {r.name}
                      </option>
                    ))}
                  </select>
                )}
                {owned ? (
                  <span className="label">✓ OWNED</span>
                ) : (
                  <button
                    className="btn"
                    disabled={disabled || busy || me.credits < b.price || (b.targeted && !target)}
                    onClick={() => buy(b.key, { action: "buff", buff: b.key, target: b.targeted ? Number(target) : null })}
                  >
                    {confirm === b.key ? `CONFIRM −${b.price}` : `BUY ${b.price}`}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="label" role="alert">
        {msg ?? (confirm ? "CLICK AGAIN TO CONFIRM" : "")}
      </p>
    </section>
  );
}

function Accuse({ me, send, closed }: { me: R3Me; send: Send; closed: boolean }) {
  const [mole, setMole] = useState<Suspect | "">("");
  const [reasons, setReasons] = useState<Partial<Record<Suspect, string>>>({});
  const [ticks, setTicks] = useState<EvidenceKey[]>([]);
  const [stake, setStake] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const first = me.accusations[0];

  return (
    <section className={styles.card} aria-label="Accusation">
      {me.status === "second" && first && (
        <p className="state-wrong" role="alert" style={{ padding: "8px 16px" }}>
          × {suspectName(first.suspect).toUpperCase()} IS NOT THE MOLE · YOU HAVE A SECOND CHANCE
        </p>
      )}
      <p className="label">{me.status === "second" ? "SECOND ACCUSATION" : "ACCUSATION"} · ONE SUBMIT · FINAL</p>

      <fieldset className={styles.fieldset}>
        <legend className="label">1 · WHO IS THE MOLE?</legend>
        <div className={styles.moles}>
          {SUSPECTS.map((s) => (
            <label key={s.key} className={mole === s.key ? "state-solved" : undefined}>
              <input type="radio" name="mole" value={s.key} checked={mole === s.key} onChange={() => (setMole(s.key), setConfirm(false))} />
              {s.name.toUpperCase()}
            </label>
          ))}
        </div>
      </fieldset>

      {mole && (
        <fieldset className={styles.fieldset}>
          <legend className="label">2 · WHY IS EACH OF THE OTHERS NOT THE MOLE?</legend>
          {SUSPECTS.filter((s) => s.key !== mole).map((s) => (
            <label key={s.key} className={styles.reason}>
              <span>{s.name.toUpperCase()}</span>
              <select
                className="input"
                value={reasons[s.key] ?? ""}
                onChange={(e) => setReasons((r) => ({ ...r, [s.key]: e.target.value }))}
              >
                <option value="">No reason</option>
                {me.reasons[s.key].map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.text}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <p className="label">REASONS APPEAR WHEN YOU OWN THE EVIDENCE THEY NEED</p>
        </fieldset>
      )}

      {mole && (
        <fieldset className={styles.fieldset}>
          <legend className="label">3 · TICK THE EVIDENCE THAT PROVES IT</legend>
          {me.notebook.length === 0 && <p className="label">YOU HAVEN&apos;T BOUGHT ANY EVIDENCE</p>}
          <div className={styles.moles}>
            {me.notebook.map((n) => (
              <label key={n.key}>
                <input
                  type="checkbox"
                  checked={ticks.includes(n.key)}
                  onChange={(e) => setTicks((t) => (e.target.checked ? [...t, n.key] : t.filter((k) => k !== n.key)))}
                />
                {n.name.toUpperCase()}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {mole && (
        <label className={styles.reason}>
          <span>STAKE (0-{MAX_STAKE}) · ADDED IF RIGHT, LOST IF WRONG</span>
          <input
            className="input"
            type="number"
            min={0}
            max={MAX_STAKE}
            value={stake}
            onChange={(e) => setStake(Math.max(0, Math.min(MAX_STAKE, Math.round(Number(e.target.value) || 0))))}
          />
        </label>
      )}

      <div className={styles.buyRow}>
        {confirm ? (
          <>
            <button
              className="btn"
              disabled={busy || closed}
              onClick={async () => {
                setBusy(true);
                const r = await send({ action: "accuse", suspect: mole, reasons, evidence: ticks.filter((k) => me.notebook.some((n) => n.key === k)), stake });
                setBusy(false);
                setConfirm(false);
                setError(r.error);
              }}
            >
              {busy ? "SENDING…" : `YES · ${suspectName(mole).toUpperCase()} IS THE MOLE`}
            </button>
            <button className="btn" onClick={() => setConfirm(false)}>
              NOT YET
            </button>
          </>
        ) : (
          <button className="btn" disabled={!mole || closed} onClick={() => setConfirm(true)}>
            SUBMIT ACCUSATION
          </button>
        )}
      </div>
      <p className="label" role="alert">
        {error ?? (closed ? "TIME IS UP" : confirm ? "THIS IS FINAL · NOTHING CAN BE CHANGED AFTER" : "")}
      </p>
    </section>
  );
}
