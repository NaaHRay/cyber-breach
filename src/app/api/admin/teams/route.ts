import { randomInt } from "node:crypto";
import { cleanName, CODE_ALPHABET, CODE_LENGTH, MAX_MEMBERS, MAX_TEAM_NAME } from "@/lib/team";
import { isAdmin, serverSupabase } from "@/lib/supabase-server";

export type AdminTeam = {
  id: number;
  code: string;
  number: number | null;
  name: string;
  named_at: string | null;
  is_test: boolean;
  joined_at: string | null;
  members: { id: number; position: number; name: string }[];
};

type Action =
  | { action: "create"; name?: string; members: string[] }
  | { action: "update"; id: number; name?: string; members?: string[] }
  | { action: "move"; memberId: number; toTeamId: number }
  | { action: "release"; id: number }
  | { action: "delete"; id: number };

const fail = (error: string, status = 400) => Response.json({ error }, { status });

async function list() {
  const { data, error } = await serverSupabase()
    .from("teams")
    .select("id, code, number, name, named_at, is_test, joined_at, members(id, position, name)")
    .order("number", { nullsFirst: false });
  if (error) throw new Error(error.message);
  for (const t of data) t.members.sort((a, b) => a.position - b.position);
  return data as AdminTeam[];
}

export async function GET(req: Request) {
  if (!isAdmin(req)) return fail("UNAUTHORISED", 401);
  return Response.json(await list());
}

export async function POST(req: Request) {
  if (!isAdmin(req)) return fail("UNAUTHORISED", 401);
  const a = (await req.json().catch(() => ({}))) as Action;
  const db = serverSupabase();
  const teams = await list();

  const nameTaken = (name: string, exceptId?: number) =>
    teams.some((t) => t.id !== exceptId && t.name.toLowerCase() === name.toLowerCase());
  const cleanMembers = (ms: unknown) =>
    Array.isArray(ms) ? ms.map((m) => cleanName(m)).filter(Boolean) : [];
  // Rewrite a roster as positions 1..n so moves and removals never leave gaps.
  const setRoster = async (teamId: number, names: string[]) => {
    const del = await db.from("members").delete().eq("team_id", teamId);
    if (del.error) throw new Error(del.error.message);
    if (!names.length) return;
    const ins = await db.from("members").insert(names.map((name, i) => ({ team_id: teamId, position: i + 1, name })));
    if (ins.error) throw new Error(ins.error.message);
  };

  switch (a.action) {
    case "create": {
      // Walk-in: next number after the real teams (test teams sit at 900+). Blank name = the team names itself on join.
      const number = Math.max(0, ...teams.filter((t) => !t.is_test).map((t) => t.number ?? 0)) + 1;
      const typed = cleanName(a.name, MAX_TEAM_NAME);
      const name = typed || `Team ${number}`;
      const members = cleanMembers(a.members);
      if (nameTaken(name)) return fail("TEAM NAME ALREADY USED");
      if (members.length > MAX_MEMBERS) return fail(`MAX ${MAX_MEMBERS} MEMBERS`);
      const taken = new Set(teams.map((t) => t.code));
      let code = "";
      do code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
      while (taken.has(code));
      const { data, error } = await db
        .from("teams")
        .insert({ code, number, name, ...(typed ? { named_at: new Date().toISOString(), named_by: "admin" } : {}) })
        .select("id")
        .single();
      if (error) return fail(error.message, 500);
      await setRoster(data.id, members);
      break;
    }
    case "update": {
      const team = teams.find((t) => t.id === a.id);
      if (!team) return fail("TEAM NOT FOUND", 404);
      if (a.name !== undefined && cleanName(a.name, MAX_TEAM_NAME) !== team.name) {
        const name = cleanName(a.name, MAX_TEAM_NAME);
        if (!name) return fail("TEAM NAME REQUIRED");
        if (nameTaken(name, team.id)) return fail("TEAM NAME ALREADY USED");
        // An admin rename counts as the team's chosen name.
        const { error } = await db
          .from("teams")
          .update({ name, named_at: new Date().toISOString(), named_by: "admin" })
          .eq("id", team.id);
        if (error) return fail(error.message, 500);
      }
      if (a.members !== undefined) {
        const members = cleanMembers(a.members);
        if (members.length > MAX_MEMBERS) return fail(`MAX ${MAX_MEMBERS} MEMBERS`);
        await setRoster(team.id, members);
      }
      break;
    }
    case "move": {
      const from = teams.find((t) => t.members.some((m) => m.id === a.memberId));
      const to = teams.find((t) => t.id === a.toTeamId);
      if (!from || !to) return fail("NOT FOUND", 404);
      if (from.id === to.id) break;
      if (to.members.length >= MAX_MEMBERS) return fail(`${to.name.toUpperCase()} IS FULL (${MAX_MEMBERS})`);
      const member = from.members.find((m) => m.id === a.memberId)!;
      // ponytail: two writes, not a transaction. Add-then-remove, so a crash between them leaves the
      // member on both teams (visible, fixable) rather than on neither.
      await setRoster(to.id, [...to.members.map((m) => m.name), member.name]);
      await setRoster(from.id, from.members.filter((m) => m.id !== member.id).map((m) => m.name));
      break;
    }
    case "release": {
      // Frees the number: the device holding it drops back to the join screen within ~15 s.
      const { error } = await db.from("teams").update({ claim_token: null, joined_at: null }).eq("id", a.id);
      if (error) return fail(error.message, 500);
      break;
    }
    case "delete": {
      const { error } = await db.from("teams").delete().eq("id", a.id);
      if (error) return fail(error.message, 500);
      break;
    }
    default:
      return fail("BAD ACTION");
  }

  return Response.json(await list());
}
