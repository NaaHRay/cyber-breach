import { ROUND1_TOTAL_MS } from "@/data/round1";
import { isPageId, ROUND_INFO, roundOfPage, type GameState } from "@/lib/game";
import { isAdmin, serverSupabase } from "@/lib/supabase-server";

type Action =
  | { type: "page"; page: string }
  | { type: "results_all" }
  | { type: "next_round"; round: number }
  | { type: "paused"; paused: boolean }
  | { type: "broadcast"; text: string | null }
  | { type: "timer"; op: "start" | "pause" | "reset" | "add" | "set"; ms?: number }
  | { type: "round1_start" }
  | { type: "round1_reset" };

export async function POST(req: Request) {
  if (!isAdmin(req)) return Response.json({ error: "UNAUTHORISED" }, { status: 401 });

  const action = (await req.json()) as Action;
  const db = serverSupabase();
  const { data: s, error } = await db.from("game_state").select("*").eq("id", 1).single<GameState>();
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const now = Date.now();
  const left = s.timer_ends_at ? Math.max(0, Date.parse(s.timer_ends_at) - now) : s.timer_remaining_ms;
  const running = !!s.timer_ends_at;
  const at = (ms: number) => new Date(now + ms).toISOString();
  let patch: Partial<GameState>;

  switch (action.type) {
    case "page":
      if (!isPageId(action.page)) return Response.json({ error: "BAD PAGE" }, { status: 400 });
      // Results goes to the projector only; "results_all" sends every screen.
      if (action.page === "results" && s.page !== "results") {
        patch = { projector_results: true };
        break;
      }
      patch = { page: action.page, projector_results: false };
      {
        // Opening round N makes N+1 the waiting room's "next" (0 = results), in either direction.
        const r = roundOfPage(action.page);
        if (r !== null) patch.next_round = ROUND_INFO[r + 1] ? r + 1 : 0;
      }
      break;
    case "results_all":
      patch = { page: "results", projector_results: false };
      break;
    case "next_round":
      if (action.round !== 0 && !ROUND_INFO[action.round]) return Response.json({ error: "BAD ROUND" }, { status: 400 });
      patch = { next_round: action.round };
      break;
    case "paused":
      patch = { paused: !!action.paused };
      break;
    case "broadcast":
      patch = { broadcast: action.text?.trim() || null };
      break;
    case "timer": {
      if (action.op === "start") patch = { timer_ends_at: running ? s.timer_ends_at : at(left) };
      else if (action.op === "pause") patch = { timer_ends_at: null, timer_remaining_ms: left };
      else if (action.op === "reset") patch = { timer_ends_at: null, timer_remaining_ms: s.timer_duration_ms };
      else {
        const ms = Number(action.ms);
        if (!Number.isFinite(ms)) return Response.json({ error: "BAD MS" }, { status: 400 });
        const next = Math.max(0, Math.round(action.op === "add" ? left + ms : ms));
        patch = running ? { timer_ends_at: at(next) } : { timer_remaining_ms: next };
        if (action.op === "set") patch.timer_duration_ms = next;
      }
      break;
    }
    case "round1_start":
      // Level clocks run from this moment; the shared timer shows the 40 min round limit.
      if (s.round1_started_at) return Response.json({ error: "ROUND 1 ALREADY STARTED · RESET FIRST" }, { status: 409 });
      patch = {
        page: "round1",
        round1_started_at: new Date(now).toISOString(),
        timer_duration_ms: ROUND1_TOTAL_MS,
        timer_ends_at: at(ROUND1_TOTAL_MS),
        round1_ends_at: at(ROUND1_TOTAL_MS),
      };
      patch.next_round = 2;
      break;
    case "round1_reset": {
      const del = await db.from("round1_attempts").delete().gte("id", 0);
      if (del.error) return Response.json({ error: del.error.message }, { status: 500 });
      const clues = await db.from("round1_clues").delete().gte("level", 0);
      if (clues.error) return Response.json({ error: clues.error.message }, { status: 500 });
      patch = { round1_started_at: null, round1_ends_at: null, timer_ends_at: null, timer_duration_ms: ROUND1_TOTAL_MS, timer_remaining_ms: ROUND1_TOTAL_MS };
      break;
    }
    default:
      return Response.json({ error: "BAD ACTION" }, { status: 400 });
  }

  // Round 1 ends for everyone when the round timer hits 0, so the timer's end is copied while Round 1 runs
  // (a paused timer never hits 0). Once Round 1 is over it stays frozen, so later timer use can't reopen it.
  if (action.type === "timer" && s.round1_started_at) {
    const live = now < Date.parse(s.round1_started_at) + ROUND1_TOTAL_MS && (!s.round1_ends_at || Date.parse(s.round1_ends_at) > now);
    if (live) {
      const endsAt = "timer_ends_at" in patch ? patch.timer_ends_at : s.timer_ends_at;
      const rest = patch.timer_remaining_ms ?? s.timer_remaining_ms;
      patch.round1_ends_at = endsAt ?? (rest === 0 ? new Date(now).toISOString() : null);
    }
  }

  const { data, error: upErr } = await db
    .from("game_state")
    .update({ ...patch, updated_at: new Date(now).toISOString() })
    .eq("id", 1)
    .select()
    .single();
  if (upErr) return Response.json({ error: upErr.message }, { status: 500 });
  return Response.json(data);
}
