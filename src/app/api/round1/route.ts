import { connection } from "next/server";
import { ROUND1_LEVELS, ROUND1_TOTAL_MS } from "@/data/round1";
import { normalizeAnswer, type LevelStatus } from "@/lib/round1";
import { loadRound1, type BoardRow } from "@/lib/round1-server";

// GET                           -> { board }            (live ranking; public)
// POST { token }                -> { me, board }        (this team's levels)
// POST { token, level, answer } -> { correct, me, board }

export type { BoardRow };

export type MeLevel = {
  level: number;
  status: LevelStatus;
  minutes: number;
  cipher: string | null; // only once opened
  clue: string | null; // free, revealed on the client by the CLUE button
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

const err = (error: string, status: number) => Response.json({ error }, { status });

function meOf(data: Awaited<ReturnType<typeof loadRound1>>, teamId: number): Me | null {
  const i = data.rows.findIndex((x) => x.team.id === teamId);
  if (i < 0) return null;
  const { team, r, wrong } = data.rows[i];
  // Answers to missed levels stay hidden until every team's clock has run out, so nobody passes them on.
  const over = data.startedAt !== null && data.now >= data.startedAt + ROUND1_TOTAL_MS;
  return {
    number: team.number,
    started: data.startedAt !== null,
    levels: r.levels.map((l, j) => {
      const src = ROUND1_LEVELS[j];
      return {
        level: l.level,
        status: l.status,
        minutes: src.minutes,
        cipher: l.status === "locked" ? null : src.cipher,
        clue: l.status === "locked" ? null : src.clue,
        answer: l.status === "solved" || (over && l.status === "timeout") ? src.answer : null,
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

export async function GET() {
  await connection();
  try {
    return Response.json({ board: (await loadRound1()).board });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: unknown; level?: unknown; answer?: unknown };
  if (typeof body.token !== "string" || !body.token) return err("NOT JOINED", 404);

  try {
    let data = await loadRound1();
    const row = data.rows.find((x) => x.team.claim_token === body.token);
    if (!row) return err("NOT JOINED", 404);

    if (body.level === undefined) return Response.json({ me: meOf(data, row.team.id), board: data.board });

    const level = Number(body.level);
    const answer = typeof body.answer === "string" ? body.answer.slice(0, 300) : "";
    if (!normalizeAnswer(answer)) return err("TYPE AN ANSWER", 400);
    if (row.r.current !== level) return err(data.startedAt === null ? "ROUND NOT STARTED" : "LEVEL CLOSED", 409);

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
