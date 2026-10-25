// Round 2 (Fortress): the four steps, pair dealing, the crack loop and scoring.
// Pure and safe for the browser (no lines here). Checked by scripts/round2.test.mjs.

export const STEPS = ["flip", "reverse_words", "reverse_text", "swap_pairs"] as const;
export type Step = (typeof STEPS)[number];

export const STEP_LABEL: Record<Step, string> = {
  flip: "FLIP A↔Z",
  reverse_words: "REVERSE WORDS",
  reverse_text: "REVERSE TEXT",
  swap_pairs: "SWAP PAIRS",
};
export const STEP_HELP: Record<Step, string> = {
  flip: "A↔Z, B↔Y … letters only",
  reverse_words: "last word first",
  reverse_text: "whole line backwards",
  swap_pairs: "in each word swap letters 1↔2, 3↔4 …",
};

// Every step is its own inverse, so cracking = the same steps in reverse order.
export function applyStep(step: Step, s: string) {
  switch (step) {
    case "flip":
      return s.replace(/[A-Za-z]/g, (c) => String.fromCharCode((c <= "Z" ? 155 : 219) - c.charCodeAt(0)));
    case "reverse_words":
      return s.split(" ").reverse().join(" ");
    case "reverse_text":
      return [...s].reverse().join("");
    case "swap_pairs":
      return s.split(" ").map((w) => w.replace(/(.)(.)/g, "$2$1")).join(" ");
  }
}

export const encode = (line: string, steps: readonly Step[]) => steps.reduce((s, st) => applyStep(st, s), line);

// 1 or 2 different steps.
export const isSteps = (v: unknown): v is Step[] =>
  Array.isArray(v) &&
  (v.length === 1 || v.length === 2) &&
  v.every((s) => STEPS.includes(s)) &&
  new Set(v).size === v.length;

export function shuffle<T>(xs: readonly T[], rand = Math.random) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// n pairs from 1..count: no repeats until every pair is used once, then each reused once before any twice.
export function dealPairs(n: number, count: number, rand = Math.random) {
  const out: number[] = [];
  const all = Array.from({ length: count }, (_, i) => i + 1);
  while (out.length < n) out.push(...shuffle(all, rand));
  return out.slice(0, n);
}

export type Assignment<Id> = { cracker: Id; hider: Id; side: "A" | "B" };

// Fewest teams the crack loop runs with: from 3 up, each team cracks two different rivals.
export const MIN_LOOP = 3;

// Loop t1..tn: ti cracks A of t(i+1) and B of t(i+2). Two teams crack each other's both. One team: nothing.
export function crackAssignments<Id>(loop: readonly Id[]): Assignment<Id>[] {
  const n = loop.length;
  if (n < 2) return [];
  return loop.flatMap((cracker, i) => [
    { cracker, hider: loop[(i + 1) % n], side: "A" as const },
    { cracker, hider: loop[(i + (n === 2 ? 1 : 2)) % n], side: "B" as const },
  ]);
}

// Assignments where a team would crack a line it already knows (same pair dealt twice).
export const loopClashes = <Id>(loop: readonly Id[], pairOf: (id: Id) => number) =>
  crackAssignments(loop).filter((a) => pairOf(a.cracker) === pairOf(a.hider));

export function shuffleLoop<Id>(ids: readonly Id[], pairOf: (id: Id) => number, rand = Math.random, tries = 5000) {
  for (let i = 0; i < tries; i++) {
    const loop = shuffle(ids, rand);
    if (!loopClashes(loop, pairOf).length) return { loop, ok: true };
  }
  return { loop: [...ids], ok: false };
}

// t = crack-clock time of the solve, T = full crack duration incl. extensions.
const frac = (t: number, T: number) => (T > 0 ? Math.min(1, Math.max(0, t / T)) : 1);
export const crackerPoints = (t: number, T: number) => Math.round(100 - 20 * frac(t, T));
export const hiderPoints = (t: number, T: number) => Math.round(50 + 50 * frac(t, T));

export const clueText = (steps: readonly Step[], level: number) =>
  level === 1
    ? `This fortress uses ${steps.length} step${steps.length > 1 ? "s" : ""}.`
    : `One step this fortress uses: ${STEP_LABEL[steps[0]]}.`;
