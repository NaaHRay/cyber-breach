import { connection } from "next/server";
import { r3Elapsed, type GameState } from "@/lib/game";
import { MAX_STAKE } from "@/lib/round3";
import { adminView3, loadRound3 } from "@/lib/round3-server";
import { isAdmin } from "@/lib/supabase-server";

// GET -> { view: AdminR3 }. POST { action, ... } -> { view, state }
//   start | reveal | reset | clock { op: pause | resume | add | end, ms? } | adjust { team, stake, score }

export type { AdminR3, AdminR3Team } from "@/lib/round3-server";

const ROUND_MS = 35 * 60_000;
const err = (error: string, status = 409) => Response.json({ error }, { status });

export async function GET(req: Request) {
  await connection();
  if (!isAdmin(req)) return err("UNAUTHORISED", 401);
  try {
    return Response.json({ view: adminView3(await loadRound3()) });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

type Body = { action?: string; op?: string; ms?: number; team?: number; stake?: number | null; score?: number | null };

export async function POST(req: Request) {
  if (!isAdmin(req)) return err("UNAUTHORISED", 401);
  const body = (await req.json().catch(() => ({}))) as Body;

  try {
    const d = await loadRound3();
    const { db, s } = d;
    const now = Date.now();
    const iso = (t: number) => new Date(t).toISOString();
    let patch: Partial<GameState> | null = null;

    switch (body.action) {
      case "start":
        if (s.r3_phase !== "idle") return err("RESET ROUND 3 FIRST");
        patch = { r3_phase: "running", r3_duration_ms: ROUND_MS, r3_elapsed_ms: 0, r3_since: iso(now), page: "round3", next_round: 0 };
        break;
      case "reveal": {
        if (s.r3_phase !== "running") return err("START ROUND 3 FIRST");
        patch = { r3_phase: "reveal", r3_elapsed_ms: r3Elapsed(s, now), r3_since: null };
        break;
      }
      case "reset":
        for (const table of ["round3_events", "round3_accusations"]) {
          const del = await db.from(table).delete().gte("id", 0);
          if (del.error) throw new Error(del.error.message);
        }
        {
          const del = await db.from("round3_adjust").delete().gte("team_id", 0);
          if (del.error) throw new Error(del.error.message);
        }
        patch = { r3_phase: "idle", r3_duration_ms: 0, r3_elapsed_ms: 0, r3_since: null };
        break;
      case "clock": {
        if (s.r3_phase !== "running") return err("ROUND 3 ISN'T RUNNING");
        const elapsed = r3Elapsed(s, now);
        if (body.op === "pause") patch = { r3_elapsed_ms: elapsed, r3_since: null };
        else if (body.op === "resume") patch = { r3_elapsed_ms: elapsed, r3_since: elapsed < s.r3_duration_ms ? iso(now) : null };
        else if (body.op === "add") {
          const ms = Number(body.ms);
          if (!Number.isFinite(ms)) return err("BAD MS", 400);
          const duration = Math.max(elapsed, s.r3_duration_ms + Math.round(ms));
          patch = { r3_duration_ms: duration, r3_elapsed_ms: elapsed, r3_since: s.r3_since && elapsed < duration ? iso(now) : null };
        } else if (body.op === "end") patch = { r3_elapsed_ms: s.r3_duration_ms, r3_since: null };
        else return err("BAD OP", 400);
        break;
      }
      case "adjust": {
        const team = Number(body.team);
        if (!d.teamById.has(team)) return err("BAD TEAM", 400);
        const stake = body.stake === null || body.stake === undefined ? null : Number(body.stake);
        const score = body.score === null || body.score === undefined ? null : Number(body.score);
        if (stake !== null && (!Number.isInteger(stake) || stake < 0 || stake > MAX_STAKE)) return err(`STAKE MUST BE 0-${MAX_STAKE}`, 400);
        if (score !== null && !Number.isFinite(score)) return err("BAD SCORE", 400);
        const { error } = await db.from("round3_adjust").upsert({ team_id: team, stake, score });
        if (error) throw new Error(error.message);
        break;
      }
      default:
        return err("BAD ACTION", 400);
    }

    let state = s;
    if (patch) {
      const up = await db.from("game_state").update({ ...patch, updated_at: iso(now) }).eq("id", 1).select().single<GameState>();
      if (up.error) throw new Error(up.error.message);
      state = up.data;
    }
    return Response.json({ view: adminView3(await loadRound3()), state });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}
