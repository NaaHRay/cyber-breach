// node scripts/round3.test.mjs
import assert from "node:assert/strict";
import { evidenceOk, MOLE, REASONS } from "../src/data/round3.ts";
import { replay, scoreR3, START_CREDITS } from "../src/lib/round3.ts";

const key = { mole: MOLE, reasonCorrect: (id) => REASONS.find((r) => r.id === id)?.correct ?? false, evidenceOk };
const id = (suspect, text) => REASONS.find((r) => r.suspect === suspect && r.text.startsWith(text)).id;
const MIN = 60_000, T = 35 * MIN;

// Data sanity: every suspect except the mole has exactly the correct reasons the spec lists; the mole has none.
const right = (s) => REASONS.filter((r) => r.suspect === s && r.correct).length;
assert.deepEqual(["priya", "dev", "karan", "sam", "nisha"].map(right), [2, 1, 2, 1, 0]);
assert.equal(new Set(REASONS.map((r) => r.id)).size, REASONS.length);

const best = { priya: id("priya", "She was in a cab"), dev: id("dev", "The gate clock"), karan: id("karan", "His 2:12"), sam: id("sam", "He signed") };

// Spec examples.
let s = scoreR3({ attempt: 1, suspect: "nisha", reasons: best, evidence: ["gate", "courier"], stake: 20, t_ms: 20 * MIN }, 50, T, key);
assert.deepEqual([s.accusation, s.reasoning + s.evidence, s.stake, s.credits, s.total], [94, 40, 20, 5, 159]);
s = scoreR3({ attempt: 1, suspect: "nisha", reasons: { ...best, sam: null }, evidence: ["vpn"], stake: 0, t_ms: 30 * MIN }, 20, T, key);
assert.deepEqual([s.accusation, s.reasoning + s.evidence, s.total], [91, 24, 117]);
s = scoreR3({ attempt: 1, suspect: "nisha", reasons: {}, evidence: [], stake: 0, t_ms: 34 * MIN }, 0, T, key);
assert.equal(s.total, 90);
s = scoreR3(
  { attempt: 1, suspect: "priya", reasons: { dev: best.dev, karan: best.karan, sam: best.sam, nisha: id("nisha", "As client") }, evidence: ["printer"], stake: 20, t_ms: 10 * MIN },
  10, T, key,
);
assert.deepEqual([s.correct, s.accusation, s.reasoning, s.evidence, s.stake, s.credits, s.total], [false, 0, 24, 0, -20, 1, 5]);
// A reason for the accused suspect itself never counts; credits cap at 15; never accusing = credits only.
s = scoreR3({ attempt: 1, suspect: "priya", reasons: { priya: best.priya }, evidence: [], stake: 0, t_ms: 0 }, 150, T, key);
assert.equal(s.reasoning, 0); assert.equal(s.credits, 15);
assert.equal(scoreR3(null, 37, T, key).total, 3.7);
// Evidence route: printer, email, or gate + courier.
assert.ok(evidenceOk(["printer"]) && evidenceOk(["email", "tip"]) && evidenceOk(["gate", "courier"]));
assert.ok(!evidenceOk(["gate"]) && !evidenceOk(["courier", "lift"]) && !evidenceOk([]));
// Stake override replaces the stake.
assert.equal(scoreR3({ attempt: 1, suspect: "nisha", reasons: {}, evidence: [], stake: 20, t_ms: 0 }, 0, T, key, 5).stake, 5);

// Ledger.
let n = 0;
const ev = (team, kind, item = null, target = null, t = 0) => ({ id: ++n, team_id: team, kind, item, target_id: target, t_ms: t });
let r = replay([ev(1, "evidence", "gate"), ev(2, "evidence", "gate"), ev(1, "evidence", "gate")]);
assert.equal(r.team(1).credits, START_CREDITS - 40); assert.equal(r.team(2).credits, START_CREDITS - 41);
assert.equal(r.invalid.get(3), "ALREADY BOUGHT"); assert.equal(r.price("gate"), 42);
ok("prices rise per purchase; no buying the same item twice");

// Any number of teams: 60 teams buy the same item, every buy is valid and the price stops at +10.
const many = Array.from({ length: 60 }, (_, i) => ev(100 + i, "evidence", "lift"));
r = replay(many);
assert.equal(r.price("lift"), 40); assert.equal(r.invalid.size, 0); assert.equal(r.team(159).credits, START_CREDITS - 40); ok("price cap +10, 60 teams");

// Overspend: 150 credits, tip 60 + email 50 + gate 40 = 150 exactly, then nothing.
r = replay([ev(1, "evidence", "tip"), ev(1, "evidence", "email"), ev(1, "evidence", "gate"), ev(1, "evidence", "door")]);
assert.equal(r.team(1).credits, 0); assert.equal(r.invalid.get(n), "NOT ENOUGH CREDITS"); ok("can't overspend");

// Steal / shield / freeze.
r = replay([ev(1, "steal", null, 2)]);
assert.equal(r.team(1).credits, 150 - 60 + 30); assert.equal(r.team(2).credits, 120); ok("steal moves 30");
r = replay([ev(2, "evidence", "tip"), ev(2, "evidence", "email"), ev(2, "evidence", "door"), ev(1, "steal", null, 2)]);
assert.equal(r.team(2).credits, 0); assert.equal(r.team(1).credits, 150 - 60 + 10); ok("steal takes all if less than 30");
r = replay([ev(2, "shield"), ev(1, "steal", null, 2), ev(1, "freeze", null, 2, 1000)]);
assert.equal(r.team(2).credits, 110); assert.equal(r.team(2).shields, 0);
assert.ok(r.feed[1].blocked); assert.equal(r.team(2).frozenUntil, 1000 + 120000); ok("shield blocks the next steal only; freeze then lands");
r = replay([ev(1, "freeze", null, 2, 5000), ev(2, "evidence", "gate", null, 60000), ev(2, "evidence", "gate", null, 125001)]);
assert.equal(r.invalid.get(n - 1), "FROZEN"); assert.ok(!r.invalid.has(n)); ok("frozen for 2 min of round clock");
r = replay([ev(1, "steal", null, 1)]); assert.equal(r.invalid.get(n), "PICK A RIVAL");
r = replay([ev(2, "evidence", "cab"), ev(1, "spy", null, 2), ev(2, "evidence", "vpn")]);
assert.deepEqual(r.team(1).spies[0].owned, ["cab"]); ok("spy snapshot at the time of spying");
r = replay([ev(1, "second"), ev(1, "second")]); assert.equal(r.invalid.get(n), "YOU ALREADY HAVE A SECOND CHANCE");

console.log("round3 ok");
function ok(m) { console.log("✓", m); }
