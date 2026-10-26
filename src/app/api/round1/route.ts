import { connection } from "next/server";
import { ROUND1_LEVELS } from "@/data/round1";
import { normalizeAnswer, type LevelStatus } from "@/lib/round1";
import { loadRound1, type BoardRow } from "@/lib/round1-server";
import { isAdmin } from "@/lib/supabase-server";

// GET                           -> { board }            (live ranking; public)
// GET  (admin)                  -> { board, detail }    (+ every team's levels and clues)
// POST { token }                -> { me, board }        (this team's levels)
// POST { token, level, answer } -> { correct, me, board }
// POST { token, clue }          -> { me, board }        (open the free clue / buy the paid one for level `clue`)

export type { BoardRow };

export type MeLevel = {
  level: number;
  status: LevelStatus;
  minutes: number;
  cipher: string | null; // only once opened
  cluePrice: number; // 0 = free
  clue: string | null; // only once this team opened (or bought) it
  answer: string | null; // solved, or after the round is over for everyone
  closeAt: number | null;
  points: number;
};

export type Me = {
  number: number;
  started: boolean;
  levels: MeLevel[];
  total: number;
  wrong: number;
  rank: number | null;
  finished: boolean;
};

export type AdminRow = {
  number: number;
  name: string;
  level: number | null;
  levels: { status: LevelStatus; points: number; paid: boolean; wrong: number }[];
};

const err = (error: string, status: number) => Response.json({ error }, { status });

type Data = Awaited<ReturnType<typeof loadRound1>>;

function meOf(data: Data, teamId: number): Me | null {
  const i = data.rows.findIndex((x) => x.team.id === teamId);
  if (i < 0) return null;
  const { team, r, wrong, clued } = data.rows[i];
  return {
    number: team.number,
    started: data.startedAt !== null,
    levels: r.levels.map((l, j) => {
      const src = ROUND1_LEVELS[j];
      const opened = l.status !== "locked";
      return {
        level: l.level,
        status: l.status,
        minutes: src.minutes,
        cipher: opened ? src.cipher : null,
        cluePrice: src.cluePrice,
        clue: opened && clued.has(l.level) ? src.clue : null,
        // Answers to missed levels stay hidden until the round is over for everyone, so nobody passes them on.
        answer: l.status === "solved" || (data.over && l.status === "timeout") ? src.answer : null,
        closeAt: l.closeAt,
        points: l.points,
      };
    }),
    total: r.total,
    wrong,
    rank: i + 1,
    finished: r.finishedAt !== null,
  };
}

const detailOf = (data: Data): AdminRow[] =>
  data.rows.map(({ team, r, clued, wrongBy }) => ({
    number: team.number,
    name: team.name,
    level: r.current,
    levels: r.levels.map((l, j) => ({
      status: l.status,
      points: l.points,
      paid: ROUND1_LEVELS[j].cluePrice > 0 && clued.has(l.level),
      wrong: wrongBy[j],
    })),
  }));

export async function GET(req: Request) {
  await connection();
  try {
    const data = await loadRound1();
    return Response.json(isAdmin(req) ? { board: data.board, detail: detailOf(data) } : { board: data.board });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: unknown; level?: unknown; answer?: unknown; clue?: unknown };
  if (typeof body.token !== "string" || !body.token) return err("NOT JOINED", 404);

  try {
    let data = await loadRound1();
    const row = data.rows.find((x) => x.team.claim_token === body.token);
    if (!row) return err("NOT JOINED", 404);
    const closed = () => err(data.startedAt === null ? "ROUND NOT STARTED" : "LEVEL CLOSED", 409);

    if (body.clue !== undefined) {
      const level = Number(body.clue);
      if (row.r.current !== level) return closed();
      const paid = ROUND1_LEVELS[level - 1].cluePrice > 0;
      if (paid && row.clued.has(level)) return err("CLUE ALREADY BOUGHT", 409);
      const ins = await data.db.from("round1_clues").insert({ team_id: row.team.id, level });
      // 23505: already opened or bought, maybe by another member a moment ago. A paid clue is never charged twice.
      if (ins.error && ins.error.code !== "23505") return err(ins.error.message, 500);
      if (ins.error && paid) return err("CLUE ALREADY BOUGHT", 409);
      data = await loadRound1();
      return Response.json({ me: meOf(data, row.team.id), board: data.board });
    }

    if (body.level === undefined) return Response.json({ me: meOf(data, row.team.id), board: data.board });

    const level = Number(body.level);
    const answer = typeof body.answer === "string" ? body.answer.slice(0, 300) : "";
    if (!normalizeAnswer(answer)) return err("TYPE AN ANSWER", 400);
    if (row.r.current !== level) return closed();

    const correct = normalizeAnswer(answer) === normalizeAnswer(ROUND1_LEVELS[level - 1].answer);
    // Timestamp from the same clock that just checked the level was open.
    const ins = await data.db
      .from("round1_attempts")
      .insert({ team_id: row.team.id, level, answer, correct, created_at: new Date(data.now).toISOString() });
    // 23505: another device of this team solved it a moment ago; that's still a solve.
    if (ins.error && ins.error.code !== "23505") return err(ins.error.message, 500);

    data = await loadRound1();
    return Response.json({ correct, me: meOf(data, row.team.id), board: data.board });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}
