// node scripts/round2.test.mjs
import assert from "node:assert/strict";
import { ROUND2_PAIRS } from "../src/data/round2-lines.ts";
import {
  applyStep, clueText, STEP_LABEL, crackAssignments, crackerPoints, dealPairs, encode, hiderPoints, isSteps, loopClashes, shuffleLoop, STEPS,
} from "../src/lib/round2.ts";

// Test vectors from the spec.
const L = "I GO PUBLIC AT NOON";
assert.equal(encode(L, ["flip"]), "R TL KFYORX ZG MLLM");
assert.equal(encode(L, ["reverse_words"]), "NOON AT PUBLIC GO I");
assert.equal(encode(L, ["reverse_text"]), "NOON TA CILBUP OG I");
assert.equal(encode(L, ["swap_pairs"]), "I OG UPLBCI TA ONNO");
assert.equal(encode(L, ["flip", "reverse_words"]), "MLLM ZG KFYORX TL R");
assert.equal(encode(L, ["reverse_words", "swap_pairs"]), "ONNO TA UPLBCI OG I");
assert.equal(applyStep("flip", "a-z, A!"), "z-a, Z!"); // punctuation unchanged

// Every step is its own inverse; cracking = same steps reversed, for every line and every 1-2 step combo.
const combos = STEPS.flatMap((a) => [[a], ...STEPS.filter((b) => b !== a).map((b) => [a, b])]);
assert.equal(combos.length, 16);
// Every choice a team can make on every line must be breakable: the ciphertext differs from the line
// (else the lock is refused), and pressing the same steps in reverse order on the workbench gives the
// exact line back, which the answer check accepts.
const norm = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
let checked = 0;
for (const pair of ROUND2_PAIRS) for (const line of pair) for (const c of combos) {
  const ct = encode(line, c);
  assert.notEqual(norm(ct), norm(line), `${line} with ${c} would be refused`);
  assert.match(ct, /^[A-Z]+( [A-Z]+)*$/, "still capitals and single spaces");
  const bench = [...c].reverse().reduce((s, st) => applyStep(st, s), ct); // workbench, one step at a time
  assert.equal(bench, line);
  checked++;
}
assert.equal(checked, 52 * 16);
assert.equal(ROUND2_PAIRS.length, 26);
assert.ok(ROUND2_PAIRS.flat().every((l) => /^[A-Z]+( [A-Z]+)*$/.test(l)), "lines: capitals and single spaces only");

assert.ok(isSteps(["flip"]) && isSteps(["swap_pairs", "flip"]));
assert.ok(!isSteps([]) && !isSteps(["flip", "flip"]) && !isSteps(["caesar"]) && !isSteps(["flip", "swap_pairs", "reverse_text"]));

// Dealing: no repeats up to 26; 28 teams -> 2 pairs used twice, none three times.
const seq = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
assert.equal(new Set(dealPairs(26, 26, seq(1))).size, 26);
const d = dealPairs(28, 26, seq(2));
const counts = Object.values(Object.groupBy(d, (x) => x)).map((g) => g.length);
assert.equal(counts.filter((c) => c === 2).length, 2);
assert.ok(counts.every((c) => c <= 2));
const d60 = dealPairs(60, 26, seq(3));
const c60 = Object.values(Object.groupBy(d60, (x) => x)).map((g) => g.length);
assert.ok(Math.max(...c60) - Math.min(...c60) <= 1, "each pair used once more before any is used again");

// Loop: each team cracks 2 fortresses from 2 different rivals; every fortress cracked exactly once.
for (const n of [3, 4, 21, 28]) {
  const ids = Array.from({ length: n }, (_, i) => i);
  const as = crackAssignments(ids);
  assert.equal(as.length, 2 * n);
  for (const id of ids) {
    const mine = as.filter((a) => a.cracker === id);
    assert.equal(mine.length, 2); assert.notEqual(mine[0].hider, mine[1].hider);
    assert.ok(mine.every((a) => a.hider !== id));
  }
  assert.equal(new Set(as.map((a) => `${a.hider}${a.side}`)).size, 2 * n);
}
assert.deepEqual(crackAssignments(["x", "y"]).map((a) => `${a.cracker}>${a.hider}${a.side}`), ["x>yA", "x>yB", "y>xA", "y>xB"]);
assert.deepEqual(crackAssignments(["solo"]), []);

// Shared pairs never crack each other.
const pairs = { a: 1, b: 1, c: 2, d: 3, e: 4, f: 5 };
assert.equal(loopClashes(["a", "b", "c", "d", "e", "f"], (t) => pairs[t]).length, 1); // a cracks b's A
const s = shuffleLoop(Object.keys(pairs), (t) => pairs[t], seq(4));
assert.ok(s.ok); assert.equal(loopClashes(s.loop, (t) => pairs[t]).length, 0);
assert.equal(shuffleLoop(["a", "b", "c"], (t) => ({ a: 1, b: 1, c: 2 })[t], seq(5), 200).ok, false); // impossible

// Scoring examples (T = 27 min).
const M = 60_000, T = 27 * M;
assert.equal(crackerPoints(12 * M, T), 91); assert.equal(hiderPoints(12 * M, T), 72);
assert.equal(crackerPoints(26 * M, T), 81); assert.equal(hiderPoints(26 * M, T), 98);
assert.equal(hiderPoints(T, T), 100); assert.equal(crackerPoints(0, T), 100);

assert.equal(clueText(["flip"], 1), "This fortress uses 1 step.");
assert.equal(clueText(["swap_pairs", "flip"], 2), "One step this fortress uses: SWAP PAIRS.");
assert.equal(clueText(["reverse_text"], 2), "One step this fortress uses: REVERSE TEXT."); // 1 step: names that step
for (const c of combos) assert.ok(c.some((s) => clueText(c, 2).includes(STEP_LABEL[s])), "clue 2 names a step the fortress uses");

console.log("round2 ok");
