import { randomBytes } from "node:crypto";
import { cleanName, defaultTeamName, MAX_MEMBERS, MAX_TEAM_NAME, parseTeamNumber, type Team } from "@/lib/team";
import { serverSupabase } from "@/lib/supabase-server";

// Each team number can be held by one device at a time (teams.claim_token).
//
// POST { number }                    -> check the number: TEAM NOT FOUND / ALREADY JOINED / team preview
// POST { number, members, name? }    -> claim it; name only if the team has none yet. Returns { team, token }
// POST { token }                     -> restore after refresh (and the 15 s re-check)
// POST { token, leave: true }        -> give the number back; a name this team typed is undone

type Row = {
  id: number;
  number: number;
  name: string;
  named_at: string | null;
  named_by: string | null;
  claim_token: string | null;
};
const COLS = "id, number, name, named_at, named_by, claim_token";

const err = (error: string, status: number) => Response.json({ error }, { status });
const alreadyJoined = (n: number) => err(`TEAM ${n} HAS ALREADY JOINED · ASK THE HOST`, 409);

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    number?: unknown;
    token?: unknown;
    members?: unknown;
    name?: unknown;
    leave?: unknown;
  };
  const db = serverSupabase();

  const out = async (row: Row) => {
    const { data: members } = await db.from("members").select("name").eq("team_id", row.id).order("position");
    const team: Team = {
      number: row.number,
      name: row.name,
      nameSet: !!row.named_at,
      members: (members ?? []).map((m) => m.name),
    };
    return team;
  };

  // --- device already holds a number ---
  if (typeof body.token === "string" && body.token) {
    const { data: row } = await db.from("teams").select(COLS).eq("claim_token", body.token).maybeSingle<Row>();
    if (!row) return err("NOT JOINED", 404); // released by admin, or left

    if (body.leave === true) {
      const release = (extra: object) =>
        db
          .from("teams")
          .update({ claim_token: null, joined_at: null, ...extra })
          .eq("id", row.id)
          .eq("claim_token", body.token as string);
      const unnamed = { named_at: null, named_by: null };
      let { error } = await release(
        row.named_by === "team" ? { ...unnamed, name: defaultTeamName(row.number) } : {},
      );
      // "Team 7" taken by someone else since: keep the typed name but let the real team retype it.
      if (error?.code === "23505") ({ error } = await release(unnamed));
      if (error) return err(error.message, 500);
      return Response.json({ ok: true });
    }
    return Response.json({ team: await out(row) });
  }

  // --- number entry ---
  const number = parseTeamNumber(String(body.number ?? ""));
  if (number === null) return err("TEAM NOT FOUND", 404);
  const { data: row } = await db.from("teams").select(COLS).eq("number", number).maybeSingle<Row>();
  if (!row) return err("TEAM NOT FOUND", 404);
  if (row.claim_token) return alreadyJoined(number);

  if (body.members === undefined) return Response.json({ team: await out(row) }); // preview only

  if (!Array.isArray(body.members)) return err("BAD MEMBERS", 400);
  const names = body.members.map((m) => cleanName(m)).filter(Boolean).slice(0, MAX_MEMBERS);
  if (names.length === 0) return err("ADD AT LEAST ONE MEMBER", 400);

  let name: string | null = null;
  if (!row.named_at) {
    name = cleanName(body.name, MAX_TEAM_NAME);
    if (!name) return err("TYPE A TEAM NAME", 400);
    const { data: clash } = await db.from("teams").select("id, name").neq("id", row.id);
    if (clash?.some((t) => t.name.toLowerCase() === name!.toLowerCase())) return err("NAME TAKEN · TRY ANOTHER", 409);
  }

  // Claim: conditional on still being free, so two devices racing for one number can't both win.
  const token = randomBytes(24).toString("base64url");
  const claimed = await db
    .from("teams")
    .update({
      claim_token: token,
      joined_at: new Date().toISOString(),
      ...(name ? { name, named_at: new Date().toISOString(), named_by: "team" } : {}),
    })
    .eq("id", row.id)
    .is("claim_token", null)
    .select(COLS)
    .maybeSingle<Row>();
  if (claimed.error) {
    if (claimed.error.code === "23505") return err("NAME TAKEN · TRY ANOTHER", 409); // unique lower(name)
    return err(claimed.error.message, 500);
  }
  if (!claimed.data) return alreadyJoined(number);

  // Replace the roster; members only exist to be shown, nothing else references them.
  const del = await db.from("members").delete().eq("team_id", row.id);
  if (del.error) return err(del.error.message, 500);
  const ins = await db.from("members").insert(names.map((n, i) => ({ team_id: row.id, position: i + 1, name: n })));
  if (ins.error) return err(ins.error.message, 500);

  return Response.json({ team: await out(claimed.data), token });
}
