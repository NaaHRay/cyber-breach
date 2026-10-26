// node scripts/round1.test.mjs
import assert from "node:assert/strict";
import { ROUND1_LEVELS, ROUND1_LIMITS_MS, ROUND1_TOTAL_MS } from "../src/data/round1.ts";
import { compareRank, levelPoints, normalizeAnswer, teamRound1 } from "../src/lib/round1.ts";

const MIN = 60_000;
const limits = ROUND1_LIMITS_MS;
const T0 = 1_000_000_000_000;
const none = () => ROUND1_LEVELS.map(() => null);

// Six levels, 5+6+6+7+8+8 = 40 min; paid clues on L4 and L5 only.
assert.deepEqual(ROUND1_LEVELS.map((l) => l.minutes), [5, 6, 6, 7, 8, 8]);
assert.equal(ROUND1_TOTAL_MS, 40 * MIN);
assert.deepEqual(ROUND1_LEVELS.map((l) => l.cluePrice), [0, 0, 0, 30, 30, 0]);

// Every ciphertext decodes to its answer with the stated method.
const shift = (s, k) => s.replace(/[A-Z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 65 + k + 26) % 26) + 65));
const atbash = (s) => s.replace(/[A-Z]/g, (c) => String.fromCharCode(155 - c.charCodeAt(0)));
const decode = [
  (s) => shift(s, -3),
  (s) => shift(s, -7),
  atbash,
  (s) => [...s].reverse().join(""),
  (s) => s.split(" ").map((w) => w.replace(/(.)(.)/g, "$2$1")).join(" "),
  (s) => atbash(s.split(" ").reverse().join(" ")),
];
ROUND1_LEVELS.forEach((l, i) => assert.equal(decode[i](l.cipher), l.answer, `L${i + 1} decodes`));

// Answers: case, spaces and punctuation ignored.
assert.equal(normalizeAnswer("the name was leaked, after midnight!"), normalizeAnswer("THE NAME WAS LEAKED AFTER MIDNIGHT"));
assert.equal(normalizeAnswer("  the door to my floor needs a card... to open "), normalizeAnswer(ROUND1_LEVELS[3].answer));

// Score formula: 100 - 20 * (used / limit), between 80 and 100. L1 at 2:30 of 5:00 = 90.
assert.equal(levelPoints(0, 5 * MIN), 100);
assert.equal(levelPoints(150_000, 5 * MIN), 90);
assert.equal(levelPoints(5 * MIN, 5 * MIN), 80);

// Not started: everything locked.
let r = teamRound1(null, limits, none(), T0);
assert.ok(r.levels.every((l) => l.status === "locked"));
assert.equal(r.current, null);

// Just started: only level 1 open, with its own 5 min deadline.
r = teamRound1(T0, limits, none(), T0 + MIN);
assert.deepEqual(r.levels.map((l) => l.status), ["open", "locked", "locked", "locked", "locked", "locked"]);
assert.equal(r.levels[0].closeAt, T0 + 5 * MIN);

// L2 opens only once L1 is solved (and its 6 min clock runs from then)...
const solved1 = [T0 + 2.5 * MIN, null, null, null, null, null];
r = teamRound1(T0, limits, solved1, T0 + 3 * MIN);
assert.equal(r.levels[0].points, 90);
assert.equal(r.levels[1].status, "open");
assert.equal(r.levels[1].closeAt, T0 + 8.5 * MIN);
// ...or times out (0 points, can't go back).
r = teamRound1(T0, limits, [T0 + 6 * MIN, null, null, null, null, null], T0 + 6 * MIN);
assert.deepEqual(r.levels.slice(0, 2).map((l) => l.status), ["timeout", "open"]);
assert.equal(r.levels[0].points, 0);
assert.equal(r.levels[1].openAt, T0 + 5 * MIN);

// L4 solved at 3:30 of 7:00: 90 without the clue, 60 with it.
const to4 = [T0, T0, T0, T0 + 3.5 * MIN, null, null];
assert.equal(teamRound1(T0, limits, to4, T0 + 4 * MIN).levels[3].points, 90);
assert.equal(teamRound1(T0, limits, to4, T0 + 4 * MIN, [0, 0, 0, 30, 0, 0]).levels[3].points, 60);

// L5 clue bought, never solved: 0, nothing charged.
r = teamRound1(T0, limits, [T0, T0, T0, T0, null, null], T0 + 20 * MIN, [0, 0, 0, 0, 30, 0]);
assert.equal(r.levels[4].status, "timeout");
assert.equal(r.levels[4].points, 0);
assert.equal(r.total, 400);

// Perfect instant run = 600; with both paid clues = 540.
assert.equal(teamRound1(T0, limits, Array(6).fill(T0), T0 + MIN).total, 600);
assert.equal(teamRound1(T0, limits, Array(6).fill(T0), T0 + MIN, [0, 0, 0, 30, 30, 0]).total, 540);

// Everything times out: finished at 40 min with 0.
r = teamRound1(T0, limits, none(), T0 + 41 * MIN);
assert.equal(r.total, 0);
assert.equal(r.finishedAt, T0 + 40 * MIN);

// Round timer hits 0 at 3:00 (host took minutes off): the open level closes then, the rest never open.
r = teamRound1(T0, limits, none(), T0 + 4 * MIN, [], T0 + 3 * MIN);
assert.ok(r.levels.every((l) => l.status === "timeout"));
assert.equal(r.current, null);
assert.equal(r.finishedAt, T0 + 3 * MIN);
// A round timer that ends later than the level clocks changes nothing.
r = teamRound1(T0, limits, none(), T0 + MIN, [], T0 + 50 * MIN);
assert.equal(r.levels[0].closeAt, T0 + 5 * MIN);

// Ties: points, then fewer wrong answers, then earlier finish (unfinished last), then fewer paid clues.
const rows = [
  { id: "late", total: 300, wrong: 0, finishedAt: 50, paid: 0 },
  { id: "wrongs", total: 300, wrong: 2, finishedAt: 10, paid: 0 },
  { id: "top", total: 350, wrong: 9, finishedAt: null, paid: 2 },
  { id: "early-paid", total: 300, wrong: 0, finishedAt: 20, paid: 1 },
  { id: "early", total: 300, wrong: 0, finishedAt: 20, paid: 0 },
  { id: "playing", total: 300, wrong: 0, finishedAt: null, paid: 0 },
];
assert.deepEqual(rows.sort(compareRank).map((x) => x.id), ["top", "early", "early-paid", "late", "playing", "wrongs"]);

console.log("round1 ok");
