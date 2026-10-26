import { ROUND1_LEVELS, ROUND1_LIMITS_MS, ROUND1_TOTAL_MS } from "@/data/round1";
import { compareRank, teamRound1 } from "@/lib/round1";
import { serverSupabase } from "@/lib/supabase-server";

// Server-only: every team's Round 1 state, ranked. Used by /api/round1 and for Round 2's running totals.

export type BoardRow = {
  number: number;
  name: string;
  total: number;
  solved: number;
  wrong: number;
  level: number | null; // level being played; null when finished or not started
  finished: boolean;
};

type TeamRow = { id: number; number: number; name: string; joined_at: string | null; claim_token: string | null };
type Attempt = { team_id: number; level: number; correct: boolean; created_at: string };
type Clue = { team_id: number; level: number };
type R1State = { round1_started_at: string | null; round1_ends_at: string | null };

export async function loadRound1() {
  const db = serverSupabase();
  const [state, teams, attempts, clues] = await Promise.all([
    db.from("game_state").select("round1_started_at, round1_ends_at").eq("id", 1).single<R1State>(),
    db.from("teams").select("id, number, name, joined_at, claim_token").returns<TeamRow[]>(),
    db.from("round1_attempts").select("team_id, level, correct, created_at").returns<Attempt[]>(),
    db.from("round1_clues").select("team_id, level").returns<Clue[]>(),
  ]);
  if (!state.data || !teams.data || !attempts.data || !clues.data) {
    throw new Error((state.error ?? teams.error ?? attempts.error ?? clues.error)?.message ?? "LOAD FAILED");
  }
  const all = attempts.data;

  const startedAt = state.data.round1_started_at ? Date.parse(state.data.round1_started_at) : null;
  const endAt = state.data.round1_ends_at ? Date.parse(state.data.round1_ends_at) : null;
  const now = Date.now();
  const rows = teams.data
    .map((t) => {
      const mine = all.filter((a) => a.team_id === t.id);
      const solvedAt = ROUND1_LEVELS.map((_, i) => {
        const hit = mine.find((a) => a.correct && a.level === i + 1);
        return hit ? Date.parse(hit.created_at) : null;
      });
      // Levels whose clue this team opened or bought (shared by every member's screen).
      const clued = new Set(clues.data.filter((c) => c.team_id === t.id).map((c) => c.level));
      const cost = ROUND1_LEVELS.map((l, i) => (clued.has(i + 1) ? l.cluePrice : 0));
      const r = teamRound1(startedAt, ROUND1_LIMITS_MS, solvedAt, now, cost, endAt);
      const wrongBy = ROUND1_LEVELS.map((_, i) => mine.filter((a) => !a.correct && a.level === i + 1).length);
      const paid = cost.filter((c) => c > 0).length;
      return { team: t, r, clued, paid, wrongBy, wrong: wrongBy.reduce((a, b) => a + b, 0), played: mine.length > 0 };
    })
    // Teams that joined, plus any that answered and were released afterwards.
    .filter((x) => x.team.joined_at || x.played)
    .sort((a, b) => compareRank({ ...a.r, wrong: a.wrong, paid: a.paid }, { ...b.r, wrong: b.wrong, paid: b.paid }) || a.team.number - b.team.number);

  const board: BoardRow[] = rows.map(({ team, r, wrong }) => ({
    number: team.number,
    name: team.name,
    total: r.total,
    solved: r.solved,
    wrong,
    level: r.current,
    finished: r.finishedAt !== null,
  }));
  // Round over for everyone: every level clock has run out, or the round timer hit 0.
  const over = startedAt !== null && now >= Math.min(startedAt + ROUND1_TOTAL_MS, endAt ?? Infinity);
  return { db, startedAt, endAt, now, over, rows, board };
}
