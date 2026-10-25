// node scripts/clock.test.mjs  (Node 23.6+ runs the .ts import directly)
import assert from "node:assert/strict";
import { parseClock } from "../src/lib/clock.ts";

assert.equal(parseClock("7"), 420_000);
assert.equal(parseClock(" 7:30 "), 450_000);
assert.equal(parseClock("0:05"), 5_000);
assert.equal(parseClock("90s"), 90_000);
assert.equal(parseClock("1.5"), 90_000);
assert.equal(parseClock("30m"), 1_800_000);
for (const bad of ["", "abc", "7:60", "-1", "7:3:0"]) assert.equal(parseClock(bad), null, bad);
console.log("clock ok");
