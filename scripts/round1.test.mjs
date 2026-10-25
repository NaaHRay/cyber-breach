// node scripts/round1.test.mjs
import assert from "node:assert/strict";
import { compareRank, levelPoints, normalizeAnswer, teamRound1 } from "../src/lib/round1.ts";

const MIN = 60_000;
const limits = [7, 9, 10, 14].map((m) => m * MIN);
const T0 = 1_000_000_000_000;

// Score formula: 100 - 20 * (used / limit), between 80 and 100.
assert.equal(levelPoints(0, 7 * MIN), 100);
assert.equal(levelPoints(3.5 * MIN, 7 * MIN), 90);
assert.equal(levelPoints(7 * MIN, 7 * MIN), 80);
assert.equal(levelPoints(4.5 * MIN, 9 * MIN), 90);

// Answers: case, spaces and punctuation ignored.
assert.equal(normalizeAnswer("the name was leaked, after midnight!"), normalizeAnswer("THE NAME WAS LEAKED AFTER MIDNIGHT"));

// Not started: everything locked.
let r = teamRound1(null, limits, [null, null, null, null], T0);
assert.deepEqual(r.levels.map((l) => l.status), ["locked", "locked", "locked", "locked"]);
assert.equal(r.current, null);

// Just started: level 1 open with a 7 min deadline.
r = teamRound1(T0, limits, [null, null, null, null], T0 + MIN);
assert.deepEqual(r.levels.map((l) => l.status), ["open", "locked", "locked", "locked"]);
assert.equal(r.levels[0].closeAt, T0 + 7 * MIN);

// L1 solved at 3.5 min (90) -> L2 opens then and its own 9 min clock runs from there.
r = teamRound1(T0, limits, [T0 + 3.5 * MIN, null, null, null], T0 + 4 * MIN);
assert.equal(r.levels[0].points, 90);
assert.equal(r.levels[1].status, "open");
assert.equal(r.levels[1].openAt, T0 + 3.5 * MIN);
assert.equal(r.levels[1].closeAt, T0 + 12.5 * MIN);
assert.equal(r.current, 2);

// L2 times out -> 0 points, L3 opens at L2's deadline.
r = teamRound1(T0, limits, [T0 + 3.5 * MIN, null, null, null], T0 + 13 * MIN);
assert.deepEqual(r.levels.map((l) => l.status), ["solved", "timeout", "open", "locked"]);
assert.equal(r.levels[2].openAt, T0 + 12.5 * MIN);
assert.equal(r.total, 90);

// A "correct" timestamp after the deadline doesn't count.
r = teamRound1(T0, limits, [T0 + 8 * MIN, null, null, null], T0 + 9 * MIN);
assert.equal(r.levels[0].status, "timeout");

// Perfect instant run = 400; finish time = last solve.
r = teamRound1(T0, limits, [T0, T0, T0, T0], T0 + MIN);
assert.equal(r.total, 400);
assert.equal(r.finishedAt, T0);

// Everything times out: finished at 40 min with 0.
r = teamRound1(T0, limits, [null, null, null, null], T0 + 41 * MIN);
assert.equal(r.total, 0);
assert.equal(r.finishedAt, T0 + 40 * MIN);
assert.equal(r.current, null);

// Ties: more points, then fewer wrong answers, then earlier finish; unfinished last.
const rows = [
  { id: "late", total: 300, wrong: 0, finishedAt: 50 },
  { id: "wrongs", total: 300, wrong: 2, finishedAt: 10 },
  { id: "top", total: 350, wrong: 9, finishedAt: null },
  { id: "early", total: 300, wrong: 0, finishedAt: 20 },
  { id: "playing", total: 300, wrong: 0, finishedAt: null },
];
assert.deepEqual(rows.sort(compareRank).map((x) => x.id), ["top", "early", "late", "playing", "wrongs"]);

console.log("round1 ok");
