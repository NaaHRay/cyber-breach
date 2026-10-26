// Shared game types and the page order the admin steps through.

export const PAGES = [
  { id: "landing", label: "Landing", round: "" },
  { id: "join", label: "Join", round: "" },
  { id: "waiting", label: "Waiting", round: "" },
  { id: "round1", label: "Round 1", round: "ROUND 1" },
  { id: "round2", label: "R2 Build/Crack", round: "ROUND 2" },
  { id: "round3", label: "Round 3", round: "ROUND 3" },
  { id: "results", label: "Results", round: "" },
] as const;

export type PageId = (typeof PAGES)[number]["id"];

export const isPageId = (v: unknown): v is PageId => PAGES.some((p) => p.id === v);

// One-line recaps for the waiting room, keyed by round number.
export const ROUND_INFO: Record<number, { name: string; rules: string }> = {
  1: { name: "DECODE", rules: "6 levels · decode the ciphertext · free clues (L4–L5 cost 30 pts) · wrong answers cost nothing · faster = more points" },
  2: { name: "FORTRESS", rules: "Build: hide your two secret lines with 1–2 steps (10 min) · Crack: break two rival fortresses (27 min)" },
  3: { name: "THE MOLE", rules: "Spend credits on evidence · find the mole · accuse with your reasons" },
};

// round1 -> 1 ... ; anything else -> null
export const roundOfPage = (page: string) => {
  const m = page.match(/^round(\d)$/);
  return m ? Number(m[1]) : null;
};

export type GameState = {
  page: PageId;
  next_round: number; // 1-3, or 0 once every round has started
  paused: boolean;
  projector_results: boolean; // Results on the projector only; teams stay on `page`
  timer_ends_at: string | null;
  timer_remaining_ms: number;
  timer_duration_ms: number;
  broadcast: string | null;
  round1_started_at: string | null;
  round1_ends_at: string | null; // the round timer's end while Round 1 runs; every open level closes then
  r2_phase: R2Phase;
  r2_duration_ms: number;
  r2_elapsed_ms: number;
  r2_since: string | null;
  r2_crack_ms: number;
  r3_phase: R3Phase;
  r3_duration_ms: number;
  r3_elapsed_ms: number;
  r3_since: string | null;
  updated_at: string;
};

export type R3Phase = "idle" | "running" | "reveal";

export const r3Elapsed = (s: GameState, now: number | null) =>
  Math.min(s.r3_duration_ms, s.r3_elapsed_ms + (s.r3_since && now !== null ? Math.max(0, now - Date.parse(s.r3_since)) : 0));

export type R2Phase = "idle" | "build" | "crack" | "wrapup";

// Round 2 phase clock: pausing stops it, so paused time never counts.
export const r2Elapsed = (s: GameState, now: number | null) =>
  Math.min(s.r2_duration_ms, s.r2_elapsed_ms + (s.r2_since && now !== null ? Math.max(0, now - Date.parse(s.r2_since)) : 0));

export const remainingMs = (s: GameState, serverNow: number | null) =>
  s.timer_ends_at && serverNow !== null
    ? Math.max(0, Date.parse(s.timer_ends_at) - serverNow)
    : s.timer_remaining_ms;

export const formatClock = (ms: number) => {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};
