import { ROUND1_LEVELS, ROUND1_LIMITS_MS } from "@/data/round1";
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

export async function loadRound1() {
  const db = serverSupabase();
  const [state, teams, attempts] = await Promise.all([
    db.from("game_state").select("round1_started_at").eq("id", 1).single<{ round1_started_at: string | null }>(),
    db.from("teams").select("id, number, name, joined_at, claim_token").returns<TeamRow[]>(),
    db.from("round1_attempts").select("team_id, level, correct, created_at").returns<Attempt[]>(),
  ]);
  if (!state.data || !teams.data || !attempts.data) {
    throw new Error((state.error ?? teams.error ?? attempts.error)?.message ?? "LOAD FAILED");
  }
  const all = attempts.data;

  const startedAt = state.data.round1_started_at ? Date.parse(state.data.round1_started_at) : null;
  const now = Date.now();
  const rows = teams.data
    .map((t) => {
      const mine = all.filter((a) => a.team_id === t.id);
      const solvedAt = ROUND1_LEVELS.map((_, i) => {
        const hit = mine.find((a) => a.correct && a.level === i + 1);
        return hit ? Date.parse(hit.created_at) : null;
      });
      const r = teamRound1(startedAt, ROUND1_LIMITS_MS, solvedAt, now);
      return { team: t, r, wrong: mine.filter((a) => !a.correct).length, played: mine.length > 0 };
    })
    // Teams that joined, plus any that answered and were released afterwards.
    .filter((x) => x.team.joined_at || x.played)
    .sort((a, b) => compareRank({ ...a.r, wrong: a.wrong }, { ...b.r, wrong: b.wrong }) || a.team.number - b.team.number);

  const board: BoardRow[] = rows.map(({ team, r, wrong }) => ({
    number: team.number,
    name: team.name,
    total: r.total,
    solved: r.solved,
    wrong,
    level: r.current,
    finished: r.finishedAt !== null,
  }));
  return { db, startedAt, now, rows, board };
}
