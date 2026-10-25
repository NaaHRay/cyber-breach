import { EVIDENCE_DOCS, evidenceOk, MOLE, REASONS, SOLUTION } from "@/data/round3";
import { r3Elapsed, type R3Phase } from "@/lib/game";
import {
  BUFFS, EVIDENCE, evidenceName, replay, scoreR3, SUSPECTS,
  type Accusation, type EvidenceKey, type FeedItem, type R3Event, type R3Score, type Suspect,
} from "@/lib/round3";
import { loadRound2 } from "@/lib/round2-server";

// Server-only: Round 3 state in one read, plus the team and admin views built from it.

type AccRow = Accusation & { id: number; team_id: number };
type Adjust = { team_id: number; stake: number | null; score: number | null };
export type R3Status = "open" | "second" | "locked"; // second = first accusation wrong, Second chance owned

// Overall ranking. r3 is null while Round 3 runs: a jump in points would give away who guessed right.
export type FinalRow = { number: number; name: string; r1: number; r2: number; r3: number | null; total: number };

const key = { mole: MOLE, reasonCorrect: (id: string) => REASONS.find((r) => r.id === id)?.correct ?? false, evidenceOk };

export async function loadRound3() {
  const r2 = await loadRound2();
  const { db, s } = r2;
  const [ev, acc, adj] = await Promise.all([
    db.from("round3_events").select("id, team_id, kind, item, target_id, t_ms").order("id").returns<R3Event[]>(),
    db.from("round3_accusations").select("id, team_id, attempt, suspect, reasons, evidence, stake, t_ms").order("attempt").returns<AccRow[]>(),
    db.from("round3_adjust").select("team_id, stake, score").returns<Adjust[]>(),
  ]);
  if (!ev.data || !acc.data || !adj.data) throw new Error((ev.error ?? acc.error ?? adj.error)?.message ?? "LOAD FAILED");

  const now = Date.now();
  const phase: R3Phase = s.r3_phase;
  const elapsed = r3Elapsed(s, now);
  const T = s.r3_duration_ms;
  const left = T - elapsed;
  const shop = replay(ev.data);
  const accsOf = (id: number) => acc.data.filter((a) => a.team_id === id);
  const adjOf = (id: number) => adj.data.find((a) => a.team_id === id);

  const statusOf = (id: number): R3Status => {
    const a = accsOf(id);
    if (!a.length) return "open";
    if (a.length === 1 && a[0].suspect !== MOLE && shop.team(id).second) return "second";
    return "locked";
  };
  const scoreOf = (id: number): R3Score => {
    const a = accsOf(id);
    const sc = scoreR3(a.at(-1) ?? null, shop.team(id).credits, T, key, adjOf(id)?.stake ?? null);
    const override = adjOf(id)?.score;
    return override === null || override === undefined ? sc : { ...sc, total: Number(override) };
  };

  // Everyone who joined or took part. Ties: earlier final accusation, then more credits.
  const ids = new Set([
    ...r2.ranked.map((x) => x.t.id),
    ...ev.data.map((e) => e.team_id),
    ...acc.data.map((a) => a.team_id),
  ]);
  const prior = new Map(r2.ranked.map((x) => [x.t.id, x]));
  const rows = [...ids]
    .filter((id) => r2.teamById.has(id))
    .map((id) => {
      const t = r2.teamById.get(id)!;
      const p = prior.get(id);
      const r3 = phase === "idle" ? 0 : scoreOf(id).total;
      const r1 = p?.r1 ?? 0;
      const r2p = p?.r2 ?? 0;
      return { id, t, r1, r2: r2p, r3, total: Math.round((r1 + r2p + r3) * 10) / 10, accT: accsOf(id).at(-1)?.t_ms ?? Infinity, credits: shop.team(id).credits };
    })
    .sort((a, b) => b.total - a.total || a.accT - b.accT || b.credits - a.credits || a.t.number - b.t.number);
  const finalBoard: FinalRow[] = rows.map((x) => ({ number: x.t.number, name: x.t.name, r1: x.r1, r2: x.r2, r3: x.r3, total: x.total }));
  const liveBoard: FinalRow[] = r2.board.map((x) => ({ ...x, r3: null }));
  const board = phase === "reveal" ? finalBoard : liveBoard;

  const name = (id: number | null) => (id === null ? "" : (r2.teamById.get(id)?.name ?? "?"));
  const feedText = (f: FeedItem) => {
    const a = name(f.team);
    const b = name(f.target);
    switch (f.kind) {
      case "evidence": return `${a} bought evidence`;
      case "shield": return `${a} bought a Shield`;
      case "second": return `${a} bought a Second chance`;
      case "spy": return `${a} spied on ${b}`;
      case "freeze": return f.blocked ? `${a} tried to freeze ${b} · blocked by a Shield` : `${a} froze ${b}`;
      case "steal": return f.blocked ? `${a} tried to steal from ${b} · blocked by a Shield` : `${a} stole ${f.amount} credits from ${b}`;
    }
  };
  const feed = [
    ...shop.feed.map((f) => ({ t: f.t, text: feedText(f) })),
    ...acc.data.map((a) => ({ t: a.t_ms, text: `${name(a.team_id)} made ${a.attempt === 1 ? "an" : "a second"} accusation` })),
  ]
    .sort((a, b) => b.t - a.t)
    .slice(0, 40);

  return { ...r2, r3: { phase, elapsed, T, left, shop, accsOf, adjOf, statusOf, scoreOf, rows, board, finalBoard, feed, events: ev.data } };
}

export type R3Data = Awaited<ReturnType<typeof loadRound3>>;

export type R3Me = {
  credits: number;
  shields: number;
  second: boolean;
  frozenUntil: number; // Round 3 clock ms
  status: R3Status;
  shop: { key: EvidenceKey; name: string; price: number; owned: boolean }[];
  notebook: { key: EvidenceKey; name: string; doc: string }[];
  spies: { team: string; t: number; owned: string[]; shields: number; second: boolean }[];
  reasons: Record<Suspect, { id: string; text: string }[]>; // only reasons whose evidence the team owns
  accusations: { attempt: number; suspect: Suspect; stake: number; t: number }[];
  rivals: { id: number; number: number; name: string }[];
  feed: { t: number; text: string }[];
  board: FinalRow[];
  reveal: { solution: string[]; score: R3Score } | null;
};

export function meOf3(d: R3Data, teamId: number): R3Me {
  const { r3 } = d;
  const st = r3.shop.team(teamId);
  const owned = new Set(st.owned);
  return {
    credits: st.credits,
    shields: st.shields,
    second: st.second,
    frozenUntil: st.frozenUntil,
    status: r3.statusOf(teamId),
    shop: EVIDENCE.map((e) => ({ key: e.key, name: e.name, price: r3.shop.price(e.key), owned: owned.has(e.key) })),
    notebook: st.owned.map((k) => ({ key: k, name: evidenceName(k), doc: EVIDENCE_DOCS[k] })),
    spies: st.spies.map((sp) => ({
      team: d.teamById.get(sp.target)?.name ?? "?",
      t: sp.t,
      owned: sp.owned.map(evidenceName),
      shields: sp.shields,
      second: sp.second,
    })),
    reasons: Object.fromEntries(
      SUSPECTS.map((s) => [s.key, REASONS.filter((r) => r.suspect === s.key && (!r.needs || owned.has(r.needs))).map((r) => ({ id: r.id, text: r.text }))]),
    ) as R3Me["reasons"],
    accusations: r3.accsOf(teamId).map((a) => ({ attempt: a.attempt, suspect: a.suspect, stake: a.stake, t: a.t_ms })),
    rivals: r3.rows.filter((x) => x.id !== teamId).map((x) => ({ id: x.id, number: x.t.number, name: x.t.name })),
    feed: r3.feed,
    board: r3.board,
    reveal: r3.phase === "reveal" ? { solution: SOLUTION, score: r3.scoreOf(teamId) } : null,
  };
}

export type AdminR3Team = {
  id: number;
  number: number;
  name: string;
  credits: number;
  owned: string[];
  shields: number;
  second: boolean;
  frozenFor: number; // ms of round clock left frozen
  status: R3Status;
  accusations: { attempt: number; suspect: string; correct: boolean; t: number; stake: number }[];
  score: R3Score;
  adjust: { stake: number | null; score: number | null };
};
export type AdminR3 = {
  phase: R3Phase;
  teams: AdminR3Team[];
  prices: { name: string; price: number }[];
  feed: { t: number; text: string }[];
  board: FinalRow[]; // always includes R3 for the host
  solution: string[];
  buffs: typeof BUFFS;
};

export function adminView3(d: R3Data): AdminR3 {
  const { r3 } = d;
  return {
    phase: r3.phase,
    teams: r3.rows.map((x) => {
      const st = r3.shop.team(x.id);
      const adj = r3.adjOf(x.id);
      return {
        id: x.id,
        number: x.t.number,
        name: x.t.name,
        credits: st.credits,
        owned: st.owned.map(evidenceName),
        shields: st.shields,
        second: st.second,
        frozenFor: Math.max(0, st.frozenUntil - r3.elapsed),
        status: r3.statusOf(x.id),
        accusations: r3.accsOf(x.id).map((a) => ({
          attempt: a.attempt,
          suspect: SUSPECTS.find((s) => s.key === a.suspect)?.name ?? a.suspect,
          correct: a.suspect === MOLE,
          t: a.t_ms,
          stake: a.stake,
        })),
        score: r3.scoreOf(x.id),
        adjust: { stake: adj?.stake ?? null, score: adj?.score === null || adj?.score === undefined ? null : Number(adj.score) },
      };
    }),
    prices: EVIDENCE.map((e) => ({ name: e.name, price: r3.shop.price(e.key) })),
    feed: r3.feed,
    board: r3.finalBoard,
    solution: SOLUTION,
    buffs: BUFFS,
  };
}
