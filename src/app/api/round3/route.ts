import { connection } from "next/server";
import { REASONS } from "@/data/round3";
import { isBuff, isEvidence, isSuspect, MAX_STAKE, SUSPECTS, type EvidenceKey, type Suspect } from "@/lib/round3";
import { loadRound3, meOf3, type R3Data } from "@/lib/round3-server";

// GET                                                        -> { board }  (public)
// POST { token }                                             -> { me }
// POST { token, action: "buy", item }                        -> buy evidence
// POST { token, action: "buff", buff, target? }              -> buy a buff (target = rival team id)
// POST { token, action: "accuse", suspect, reasons, evidence, stake }

export type { R3Me, FinalRow } from "@/lib/round3-server";

const err = (error: string, status = 409) => Response.json({ error }, { status });

export async function GET() {
  await connection();
  try {
    return Response.json({ board: (await loadRound3()).r3.board });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof body.token !== "string" || !body.token) return err("NOT JOINED", 404);

  try {
    let d: R3Data = await loadRound3();
    const team = d.teams.find((t) => t.claim_token === body.token);
    if (!team) return err("NOT JOINED", 404);
    const { r3 } = d;
    const open = r3.phase === "running" && r3.left > 0;
    const status = r3.statusOf(team.id);

    if (body.action === "buy" || body.action === "buff") {
      if (!open) return err("THE SHOP IS CLOSED");
      if (status === "locked") return err("YOUR ACCUSATION IS IN · THE SHOP IS CLOSED FOR YOU");
      const st = r3.shop.team(team.id);
      if (st.frozenUntil > r3.elapsed) return err("FROZEN");

      let row: { kind: string; item: string | null; target_id: number | null };
      if (body.action === "buy") {
        if (!isEvidence(body.item)) return err("BAD ITEM", 400);
        row = { kind: "evidence", item: body.item, target_id: null };
      } else {
        if (!isBuff(body.buff)) return err("BAD BUFF", 400);
        const target = body.target === undefined || body.target === null ? null : Number(body.target);
        if (target !== null && !r3.rows.some((x) => x.id === target)) return err("PICK A RIVAL", 400);
        row = { kind: body.buff, item: null, target_id: target };
      }

      // Insert, then replay the whole ledger: if this action can't be afforded at its turn
      // (another device or a Steal got there first) it's invalid, so remove it and say why.
      const ins = await d.db
        .from("round3_events")
        .insert({ team_id: team.id, ...row, t_ms: Math.round(r3.elapsed) })
        .select("id")
        .single<{ id: number }>();
      if (ins.error) return err(ins.error.message, 500);
      d = await loadRound3();
      const why = d.r3.shop.invalid.get(ins.data.id);
      if (why) {
        await d.db.from("round3_events").delete().eq("id", ins.data.id);
        return err(why);
      }
    } else if (body.action === "accuse") {
      if (!open) return err("TIME IS UP");
      if (status === "locked") return err("YOUR ACCUSATION IS ALREADY IN");
      if (!isSuspect(body.suspect)) return err("PICK THE MOLE", 400);
      const accused: Suspect = body.suspect;
      const owned = new Set<string>(r3.shop.team(team.id).owned);

      // One reason (or "No reason") per other suspect, only from evidence this team owns.
      const given = (body.reasons ?? {}) as Record<string, unknown>;
      const reasons: Partial<Record<Suspect, string | null>> = {};
      for (const s of SUSPECTS) {
        if (s.key === accused) continue;
        const id = given[s.key];
        if (id === null || id === undefined || id === "") {
          reasons[s.key] = null;
          continue;
        }
        const r = REASONS.find((x) => x.id === id && x.suspect === s.key);
        if (!r || (r.needs && !owned.has(r.needs))) return err("BAD REASON", 400);
        reasons[s.key] = r.id;
      }
      const evidence = [...new Set(Array.isArray(body.evidence) ? body.evidence : [])].filter(
        (k): k is EvidenceKey => isEvidence(k) && owned.has(k),
      );
      const stake = Number(body.stake ?? 0);
      if (!Number.isInteger(stake) || stake < 0 || stake > MAX_STAKE) return err(`STAKE MUST BE 0-${MAX_STAKE}`, 400);

      const attempt = r3.accsOf(team.id).length + 1;
      const ins = await d.db.from("round3_accusations").insert({
        team_id: team.id,
        attempt,
        suspect: accused,
        reasons,
        evidence,
        stake,
        t_ms: Math.round(r3.elapsed),
      });
      // 23505: a second device submitted the same attempt a moment earlier.
      if (ins.error) return err(ins.error.code === "23505" ? "YOUR ACCUSATION IS ALREADY IN" : ins.error.message, ins.error.code === "23505" ? 409 : 500);
      d = await loadRound3();
    } else if (body.action !== undefined) {
      return err("BAD ACTION", 400);
    }

    return Response.json({ me: meOf3(d, team.id) });
  } catch (e) {
    return err((e as Error).message, 500);
  }
}
