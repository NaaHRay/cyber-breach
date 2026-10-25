// node scripts/teams-csv.test.mjs
import assert from "node:assert/strict";
import { groupTeams, parseCsv } from "./teams-csv.mjs";

// One row per team, quoted comma, BOM-free CRLF, blank trailing line.
const wide = groupTeams(parseCsv('Team Name,Member 1,Member 2,Member 3\r\n"Bits, Bytes",Asha,Ravi,\r\nNull Ptr,Zoya,,\r\n\r\n'));
assert.deepEqual(wide, [
  { name: "Bits, Bytes", members: ["Asha", "Ravi"] },
  { name: "Null Ptr", members: ["Zoya"] },
]);

// One row per person, team names differing only in case/spacing get merged.
const long = groupTeams(parseCsv("Participant Name,Team\nAsha,Root  Kit\nRavi,root kit\nZoya,Null Ptr\n"));
assert.deepEqual(long, [
  { name: "Root Kit", members: ["Asha", "Ravi"] },
  { name: "Null Ptr", members: ["Zoya"] },
]);

// Escaped quotes and missing team column.
assert.deepEqual(parseCsv('a,"say ""hi"""'), [["a", 'say "hi"']]);
assert.throws(() => groupTeams(parseCsv("Name,Email\nA,b")), /No "team" column/);

console.log("teams-csv ok");
