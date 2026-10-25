// CSV -> [{ name, members }] for seed-teams.mjs. Checked by teams-csv.test.mjs.

// RFC 4180-ish: quoted fields, "" escapes, commas/newlines inside quotes.
export function parseCsv(text) {
  const rows = [[]];
  let field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\n") {
      rows.at(-1).push(field);
      field = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") field += c;
  }
  rows.at(-1).push(field);
  return rows.filter((r) => r.some((f) => f.trim()));
}

// Header needs a "team" column plus member/name/participant column(s).
// One row per team (Member 1, Member 2, ...) or one row per person (Team, Name) both work.
export function groupTeams(rows) {
  const [header, ...body] = rows;
  const teamCol = header.findIndex((h) => /team/i.test(h));
  if (teamCol < 0) throw new Error(`No "team" column in header: ${header.join(" | ")}`);
  const memberCols = header
    .map((_, i) => i)
    .filter((i) => i !== teamCol && /member|participant|name|student/i.test(header[i]));
  if (!memberCols.length) throw new Error(`No member/name column in header: ${header.join(" | ")}`);

  const teams = new Map();
  for (const row of body) {
    const name = (row[teamCol] ?? "").trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLowerCase();
    if (!teams.has(key)) teams.set(key, { name, members: [] });
    for (const i of memberCols) {
      const m = (row[i] ?? "").trim().replace(/\s+/g, " ");
      if (m) teams.get(key).members.push(m);
    }
  }
  return [...teams.values()];
}
