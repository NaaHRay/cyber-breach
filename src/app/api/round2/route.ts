import { connection } from "next/server";
import { lineOf } from "@/data/round2-lines";
import { normalizeAnswer } from "@/lib/round1";
import { encode, isSteps } from "@/lib/round2";
import { loadRound2, meOf, type R2Data } from "@/lib/round2-server";

// GET                                         -> { board }   (R1 + R2 ranking; public)
// POST { token }                              -> { me, board }
// POST { token, action: "lock", side, steps } -> lock one of this team's fortresses (Build only, final)
// POST { token, action: "clue", id }          -> next clue level for a target (recorded)
// POST { token, action: "answer", id, answer } -> { correct, me, board }

export type { R2Me, TotalRow } from "@/lib/round2-server";

const err = (error: string, status: number) => Response.json({ error }, { status });
const left = (d: R2Data) => d.s.r2_duration_ms - d.elapsed;

export async function GET() {
  await connection();
  try {
    return Response.json({ board: (await loadRound2()).board });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof body.token !== "string" || !body.token) return err("NOT JOINED", 404);

  try {
    let d = await loadRound2();
    const team = d.teams.find((t) => t.claim_token === body.token);
    if (!team) return err("NOT JOINED", 404);
    const mine = d.r2ById.get(team.id);
    let correct: boolean | undefined;

    if (body.action === "lock") {
      if (d.phase !== "build") return err("BUILD IS NOT RUNNING", 409);
      if (left(d) <= 0) return err("BUILD IS OVER", 409);
      if (!mine) return err("YOUR TEAM IS NOT IN ROUND 2 · SEE THE HOST", 409);
      if (body.side !== "A" && body.side !== "B") return err("BAD FORTRESS", 400);
      if (!isSteps(body.steps)) return err("PICK 1 OR 2 DIFFERENT STEPS", 400);
      const line = lineOf(mine.pair, body.side);
      const ciphertext = encode(line, body.steps);
      if (normalizeAnswer(ciphertext) === normalizeAnswer(line)) return err("THAT LEAVES THE LINE UNCHANGED · PICK OTHER STEPS", 400);
      const { data, error } = await d.db
        .from("round2_fortresses")
        .update({ steps: body.steps, ciphertext, locked_at: new Date().toISOString() })
        .eq("team_id", team.id)
        .eq("side", body.side)
        .is("locked_at", null)
        .select("id");
      if (error) return err(error.message, 500);
      if (!data.length) return err("ALREADY LOCKED", 409);
    } else if (body.action === "clue" || body.action === "answer") {
      const a = d.assignments.find((x) => x.fort.id === Number(body.id) && x.cracker === team.id);
      if (!a || d.phase !== "crack") return err("NOT YOUR TARGET", 409);
      const f = a.fort;

      if (body.action === "clue") {
        const level = Math.min(2, f.clue_level + 1);
        const { error } = await d.db.from("round2_fortresses").update({ clue_level: level }).eq("id", f.id).lt("clue_level", level);
        if (error) return err(error.message, 500);
      } else {
        if (left(d) <= 0) return err("CRACK IS OVER", 409);
        if (f.cracked_ms !== null) return err("ALREADY SOLVED", 409);
        const answer = typeof body.answer === "string" ? body.answer.slice(0, 300) : "";
        if (!normalizeAnswer(answer)) return err("TYPE AN ANSWER", 400);
        correct = normalizeAnswer(answer) === normalizeAnswer(lineOf(d.pairOf(a.hider), a.side));
        if (correct) {
          // t = crack-clock time now (paused time excluded). Conditional: a second device can't re-time it.
          const { error } = await d.db
            .from("round2_fortresses")
            .update({ cracked_ms: Math.round(d.elapsed) })
            .eq("id", f.id)
            .is("cracked_ms", null);
          if (error) return err(error.message, 500);
        }
      }
    } else if (body.action !== undefined) {
      return err("BAD ACTION", 400);
    }

    if (body.action) d = await loadRound2();
    return Response.json({ correct, me: meOf(d, team.id), board: d.board });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}
