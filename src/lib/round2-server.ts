import { lineOf } from "@/data/round2-lines";
import { r2Elapsed, type GameState, type R2Phase } from "@/lib/game";
import { loadRound1 } from "@/lib/round1-server";
import { clueText, crackAssignments, crackerPoints, encode, hiderPoints, loopClashes, type Step } from "@/lib/round2";

// Server-only: everything about Round 2 in one read, plus the per-team and admin views built from it.

export type Side = "A" | "B";
export type Fort = {
  id: number;
  team_id: number;
  side: Side;
  steps: Step[] | null;
  ciphertext: string | null;
  locked_at: string | null;
  cracked_ms: number | null;
  clue_level: number;
};
type R2Team = { team_id: number; pair: number; loop_pos: number | null };
type TeamRow = { id: number; number: number; name: string; joined_at: string | null; claim_token: string | null };

// Overall ranking during Round 2: Round 1 + Round 2.
export type TotalRow = { number: number; name: string; r1: number; r2: number; total: number };

export async function loadRound2() {
  const r1 = await loadRound1();
  const db = r1.db;
  const [state, teams, r2t, forts] = await Promise.all([
    db.from("game_state").select("*").eq("id", 1).single<GameState>(),
    db.from("teams").select("id, number, name, joined_at, claim_token").returns<TeamRow[]>(),
    db.from("round2_teams").select("team_id, pair, loop_pos").returns<R2Team[]>(),
    db.from("round2_fortresses").select("id, team_id, side, steps, ciphertext, locked_at, cracked_ms, clue_level").returns<Fort[]>(),
  ]);
  if (!state.data || !teams.data || !r2t.data || !forts.data) {
    throw new Error((state.error ?? teams.error ?? r2t.error ?? forts.error)?.message ?? "LOAD FAILED");
  }
  const s = state.data;
  const now = Date.now();
  const phase: R2Phase = s.r2_phase;
  const elapsed = r2Elapsed(s, now);
  const T = s.r2_crack_ms;
  const crackStarted = phase === "crack" || phase === "wrapup";
  const crackNow = phase === "crack" ? elapsed : phase === "wrapup" ? T : 0; // wrap-up: uncracked = never cracked

  const teamById = new Map(teams.data.map((t) => [t.id, t]));
  const r2ById = new Map(r2t.data.map((t) => [t.team_id, t]));
  const pairOf = (id: number) => r2ById.get(id)?.pair ?? 0;
  const loop = r2t.data
    .filter((t) => t.loop_pos !== null)
    .sort((a, b) => a.loop_pos! - b.loop_pos!)
    .map((t) => t.team_id);
  const fortOf = (team: number, side: Side) => forts.data.find((f) => f.team_id === team && f.side === side)!;
  const assignments = crackAssignments(loop).map((a) => ({ ...a, fort: fortOf(a.hider, a.side) }));

  // Per-team Round 2 points, finish time and clue levels (tie-breaks).
  const stats = new Map<number, { r2: number; solved: number[]; clues: number }>();
  const stat = (id: number) => stats.get(id) ?? (stats.set(id, { r2: 0, solved: [], clues: 0 }), stats.get(id)!);
  if (crackStarted) {
    for (const { cracker, hider, fort } of assignments) {
      const c = stat(cracker);
      c.clues += fort.clue_level;
      if (fort.cracked_ms !== null) {
        c.r2 += crackerPoints(fort.cracked_ms, T);
        c.solved.push(fort.cracked_ms);
      }
      stat(hider).r2 += hiderPoints(fort.cracked_ms ?? crackNow, T);
    }
  }
  const finishOf = (id: number) => {
    const st = stats.get(id);
    const mine = assignments.filter((a) => a.cracker === id).length;
    return st && mine && st.solved.length === mine ? Math.max(...st.solved) : Infinity;
  };

  const r1Total = new Map(r1.rows.map((x) => [x.team.id, x.r.total]));
  const ranked = teams.data
    .filter((t) => t.joined_at || r1Total.has(t.id) || r2ById.has(t.id))
    .map((t) => {
      const r1p = r1Total.get(t.id) ?? 0;
      const r2p = stats.get(t.id)?.r2 ?? 0;
      return { t, r1: r1p, r2: r2p, total: Math.round((r1p + r2p) * 10) / 10, finish: finishOf(t.id), clues: stats.get(t.id)?.clues ?? 0 };
    })
    .sort((a, b) => b.total - a.total || a.finish - b.finish || a.clues - b.clues || a.t.number - b.t.number);
  const board: TotalRow[] = ranked.map((x) => ({ number: x.t.number, name: x.t.name, r1: x.r1, r2: x.r2, total: x.total }));

  return { db, s, now, phase, elapsed, T, crackStarted, crackNow, teams: teams.data, teamById, r2: r2t.data, r2ById, pairOf, loop, forts: forts.data, fortOf, assignments, ranked, board };
}

export type R2Data = Awaited<ReturnType<typeof loadRound2>>;

export type OwnFort = {
  side: Side;
  line: string; // the team's own line: they already know it
  steps: Step[] | null;
  ciphertext: string | null;
  locked: boolean;
  cracked_ms: number | null; // only once Crack has started
  points: number | null; // hider points, provisional until Crack ends
};
export type Target = {
  id: number;
  side: Side;
  ciphertext: string;
  solved_ms: number | null;
  points: number | null;
  clues: string[];
  answer: string | null; // after solving, or at wrap-up
  steps: Step[] | null; // wrap-up only
};
export type R2Me = {
  number: number;
  inRound: boolean; // dealt a pair at Build start
  inLoop: boolean; // still in the crack loop
  pair: number | null;
  own: OwnFort[];
  targets: Target[]; // empty until Crack starts: rivals stay hidden
  r1: number;
  r2: number;
  total: number;
  rank: number;
};

export function meOf(d: R2Data, teamId: number): R2Me {
  const mine = d.r2ById.get(teamId);
  const inLoop = mine?.loop_pos !== null && mine?.loop_pos !== undefined;
  const rankIdx = d.ranked.findIndex((x) => x.t.id === teamId);
  const row = d.ranked[rankIdx];
  const hidden = (f: Fort) => d.assignments.some((a) => a.fort.id === f.id);

  return {
    number: d.teamById.get(teamId)!.number,
    inRound: !!mine,
    inLoop,
    pair: mine?.pair ?? null,
    own: mine
      ? (["A", "B"] as const).map((side) => {
          const f = d.fortOf(teamId, side);
          return {
            side,
            line: lineOf(mine.pair, side),
            steps: f.steps,
            ciphertext: f.ciphertext,
            locked: !!f.locked_at,
            cracked_ms: d.crackStarted ? f.cracked_ms : null,
            points: d.crackStarted && hidden(f) ? hiderPoints(f.cracked_ms ?? d.crackNow, d.T) : null,
          };
        })
      : [],
    targets: d.crackStarted
      ? d.assignments
          .filter((a) => a.cracker === teamId)
          .map(({ fort: f, hider, side }) => ({
            id: f.id,
            side,
            ciphertext: f.ciphertext ?? "",
            solved_ms: f.cracked_ms,
            points: f.cracked_ms !== null ? crackerPoints(f.cracked_ms, d.T) : null,
            clues: Array.from({ length: f.clue_level }, (_, i) => clueText(f.steps ?? [], i + 1)),
            answer: f.cracked_ms !== null || d.phase === "wrapup" ? lineOf(d.pairOf(hider), side) : null,
            steps: d.phase === "wrapup" ? f.steps : null,
          }))
      : [],
    r1: row?.r1 ?? 0,
    r2: row?.r2 ?? 0,
    total: row?.total ?? 0,
    rank: rankIdx + 1,
  };
}

export type AdminFort = {
  id: number;
  side: Side;
  line: string;
  steps: Step[] | null;
  ciphertext: string | null;
  locked: boolean;
  cracked_ms: number | null;
  clue_level: number;
  cracker: number | null; // team number
};
export type AdminR2 = {
  phase: R2Phase;
  pairs: number;
  joined: number;
  teams: { id: number; number: number; name: string; pair: number; inLoop: boolean; forts: AdminFort[] }[];
  loop: { id: number; number: number; name: string; cracksA: string; cracksB: string; clash: boolean }[];
  clashes: number;
  reused: { pair: number; teams: string[] }[];
  late: { number: number; name: string }[]; // joined after Build started: not in Round 2
  board: TotalRow[];
};

export function adminView(d: R2Data, pairs: number): AdminR2 {
  const num = (id: number) => d.teamById.get(id)?.number ?? 0;
  const name = (id: number) => d.teamById.get(id)?.name ?? "?";
  const clashes = loopClashes(d.loop, d.pairOf);
  const byPair = Object.groupBy(d.r2, (t) => t.pair);
  return {
    phase: d.phase,
    pairs,
    joined: d.teams.filter((t) => t.joined_at).length,
    teams: d.r2
      .map((t) => ({
        id: t.team_id,
        number: num(t.team_id),
        name: name(t.team_id),
        pair: t.pair,
        inLoop: t.loop_pos !== null,
        forts: (["A", "B"] as const).map((side) => {
          const f = d.fortOf(t.team_id, side);
          const a = d.assignments.find((x) => x.fort.id === f.id);
          return {
            id: f.id,
            side,
            line: lineOf(t.pair, side),
            steps: f.steps,
            ciphertext: f.ciphertext,
            locked: !!f.locked_at,
            cracked_ms: f.cracked_ms,
            clue_level: f.clue_level,
            cracker: a ? num(a.cracker) : null,
          };
        }),
      }))
      .sort((a, b) => a.number - b.number),
    loop: d.loop.map((id) => {
      const mine = d.assignments.filter((a) => a.cracker === id);
      const label = (side: Side) => {
        const a = mine.find((x) => x.side === side);
        return a ? `${num(a.hider)} · ${name(a.hider)}` : "—";
      };
      return { id, number: num(id), name: name(id), cracksA: label("A"), cracksB: label("B"), clash: clashes.some((c) => c.cracker === id) };
    }),
    clashes: clashes.length,
    reused: Object.entries(byPair)
      .filter(([, ts]) => ts!.length > 1)
      .map(([pair, ts]) => ({ pair: Number(pair), teams: ts!.map((t) => name(t.team_id)) })),
    late: d.phase === "idle" ? [] : d.teams.filter((t) => t.joined_at && !d.r2ById.has(t.id)).map((t) => ({ number: t.number, name: t.name })),
    board: d.board,
  };
}

// Any fortress still unlocked when Build ends gets steps = [flip].
export async function autoLock(d: R2Data) {
  const open = d.forts.filter((f) => !f.locked_at);
  const at = new Date().toISOString();
  for (const f of open) {
    const line = lineOf(d.pairOf(f.team_id), f.side);
    const { error } = await d.db
      .from("round2_fortresses")
      .update({ steps: ["flip"], ciphertext: encode(line, ["flip"]), locked_at: at })
      .eq("id", f.id)
      .is("locked_at", null);
    if (error) throw new Error(error.message);
  }
  return open.length;
}
