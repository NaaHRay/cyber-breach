import { connection } from "next/server";
import { ROUND2_PAIRS } from "@/data/round2-lines";
import { r2Elapsed, ROUND_INFO, type GameState } from "@/lib/game";
import { dealPairs, loopClashes, MIN_LOOP, shuffle, shuffleLoop } from "@/lib/round2";
import { adminView, autoLock, loadRound2, type R2Data } from "@/lib/round2-server";
import { isAdmin } from "@/lib/supabase-server";

// GET -> AdminR2. POST { action, ... } -> { view: AdminR2, state: GameState }
//   build_start | crack_start | wrapup_start | reset
//   clock { op: pause | resume | add | end, ms? }
//   shuffle | swap { a, b } | remove { team } | restore { team }   (team ids; Build phase only)

export type { AdminR2 } from "@/lib/round2-server";

const MIN = 60_000;
const BUILD_MS = 10 * MIN;
const CRACK_MS = 27 * MIN;
const WRAPUP_MS = 5 * MIN;
const PAIRS = ROUND2_PAIRS.length;

const err = (error: string, status = 409) => Response.json({ error }, { status });

export async function GET(req: Request) {
  await connection();
  if (!isAdmin(req)) return err("UNAUTHORISED", 401);
  try {
    return Response.json({ view: adminView(await loadRound2(), PAIRS) });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

type Body = { action?: string; op?: string; ms?: number; a?: number; b?: number; team?: number };

export async function POST(req: Request) {
  if (!isAdmin(req)) return err("UNAUTHORISED", 401);
  const body = (await req.json().catch(() => ({}))) as Body;

  try {
    const d = await loadRound2();
    const { db, s } = d;
    const now = Date.now();
    const iso = (t: number) => new Date(t).toISOString();
    let patch: Partial<GameState> | null = null;
    const startPhase = (phase: GameState["r2_phase"], ms: number): Partial<GameState> => ({
      r2_phase: phase,
      r2_duration_ms: ms,
      r2_elapsed_ms: 0,
      r2_since: iso(now),
    });
    const setLoop = async (ids: number[]) => {
      for (const [i, id] of ids.entries()) {
        const { error } = await db.from("round2_teams").update({ loop_pos: i }).eq("team_id", id);
        if (error) throw new Error(error.message);
      }
    };
    const needBuild = () => (d.phase === "build" ? null : err("ONLY BEFORE CRACK STARTS (DURING BUILD)"));
    const inLoop = (id: unknown) => d.loop.includes(Number(id));

    switch (body.action) {
      case "build_start": {
        if (d.phase !== "idle") return err("RESET ROUND 2 FIRST");
        const ids = shuffle(d.teams.filter((t) => t.joined_at).map((t) => t.id));
        if (ids.length < MIN_LOOP) return err(`NEED AT LEAST ${MIN_LOOP} JOINED TEAMS (${ids.length} JOINED)`);
        const pairs = dealPairs(ids.length, PAIRS);
        const pairOf = (id: number) => pairs[ids.indexOf(id)];
        const { loop } = shuffleLoop(ids, pairOf); // a clash-free loop if one exists; the admin page flags it otherwise
        const del = await db.from("round2_teams").delete().gte("team_id", 0);
        if (del.error) throw new Error(del.error.message);
        const ins = await db.from("round2_teams").insert(ids.map((id) => ({ team_id: id, pair: pairOf(id), loop_pos: loop.indexOf(id) })));
        if (ins.error) throw new Error(ins.error.message);
        const fins = await db.from("round2_fortresses").insert(ids.flatMap((id) => [{ team_id: id, side: "A" }, { team_id: id, side: "B" }]));
        if (fins.error) throw new Error(fins.error.message);
        patch = { ...startPhase("build", BUILD_MS), r2_crack_ms: 0, page: "round2", next_round: ROUND_INFO[3] ? 3 : 0 };
        break;
      }
      case "crack_start": {
        if (d.phase !== "build") return err("START BUILD FIRST");
        if (d.loop.length < MIN_LOOP) return err(`NEED AT LEAST ${MIN_LOOP} TEAMS IN THE LOOP`);
        if (loopClashes(d.loop, d.pairOf).length) return err("A TEAM WOULD CRACK ITS OWN PAIR · RESHUFFLE OR SWAP");
        await autoLock(d);
        patch = { ...startPhase("crack", CRACK_MS), r2_crack_ms: CRACK_MS };
        break;
      }
      case "wrapup_start":
        if (d.phase !== "crack") return err("CRACK HASN'T STARTED");
        patch = startPhase("wrapup", WRAPUP_MS); // r2_crack_ms (T) is kept for scoring
        break;
      case "reset": {
        const del = await db.from("round2_teams").delete().gte("team_id", 0);
        if (del.error) throw new Error(del.error.message);
        patch = { r2_phase: "idle", r2_duration_ms: 0, r2_elapsed_ms: 0, r2_since: null, r2_crack_ms: 0 };
        break;
      }
      case "clock": {
        if (d.phase === "idle") return err("NO ROUND 2 CLOCK YET");
        // Fold the running part into elapsed first, so every op starts from "now".
        const elapsed = r2Elapsed(s, now);
        const wasRunning = !!s.r2_since;
        if (body.op === "pause") patch = { r2_elapsed_ms: elapsed, r2_since: null };
        else if (body.op === "resume") patch = { r2_elapsed_ms: elapsed, r2_since: elapsed < s.r2_duration_ms ? iso(now) : null };
        else if (body.op === "add") {
          const ms = Number(body.ms);
          if (!Number.isFinite(ms)) return err("BAD MS", 400);
          const duration = Math.max(elapsed, s.r2_duration_ms + Math.round(ms));
          patch = { r2_duration_ms: duration, r2_elapsed_ms: elapsed, r2_since: wasRunning && elapsed < duration ? iso(now) : null };
          if (d.phase === "crack") patch.r2_crack_ms = duration; // T includes extensions
        } else if (body.op === "end") {
          // Ending Crack early keeps T at the full scheduled length, so nobody's points change.
          patch = { r2_elapsed_ms: s.r2_duration_ms, r2_since: null };
          if (d.phase === "build") await autoLock(d);
        } else return err("BAD OP", 400);
        break;
      }
      case "shuffle": {
        const bad = needBuild();
        if (bad) return bad;
        const r = shuffleLoop(d.loop, d.pairOf);
        if (!r.ok) return err("NO CLASH-FREE LOOP EXISTS FOR THESE TEAMS · REMOVE A TEAM");
        await setLoop(r.loop);
        break;
      }
      case "swap": {
        const bad = needBuild();
        if (bad) return bad;
        if (!inLoop(body.a) || !inLoop(body.b) || body.a === body.b) return err("PICK TWO DIFFERENT TEAMS IN THE LOOP", 400);
        const loop = [...d.loop];
        const i = loop.indexOf(Number(body.a));
        const j = loop.indexOf(Number(body.b));
        [loop[i], loop[j]] = [loop[j], loop[i]];
        await setLoop(loop);
        break;
      }
      case "remove": {
        const bad = needBuild();
        if (bad) return bad;
        if (!inLoop(body.team)) return err("NOT IN THE LOOP", 400);
        const { error } = await db.from("round2_teams").update({ loop_pos: null }).eq("team_id", Number(body.team));
        if (error) throw new Error(error.message);
        await setLoop(d.loop.filter((id) => id !== Number(body.team)));
        break;
      }
      case "restore": {
        const bad = needBuild();
        if (bad) return bad;
        if (!d.r2ById.has(Number(body.team)) || inLoop(body.team)) return err("NOT A REMOVED TEAM", 400);
        await setLoop([...d.loop, Number(body.team)]);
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
    const fresh: R2Data = await loadRound2();
    return Response.json({ view: adminView(fresh, PAIRS), state });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}
