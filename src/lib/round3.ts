// Round 3 (The Mole): shop catalogue, the credit ledger and scoring. Pure and browser-safe:
// the answer and which reasons are right live in src/data/round3.ts and are passed in.
// Checked by scripts/round3.test.mjs.

export const START_CREDITS = 150;
export const PRICE_CAP = 10; // each purchase of an evidence item raises its price by 1, up to +10
export const FREEZE_MS = 2 * 60_000;
export const STEAL_AMOUNT = 30;
export const MAX_STAKE = 20;

export const SUSPECTS = [
  { key: "dev", name: "Dev", role: "Head of Security" },
  { key: "priya", name: "Priya", role: "Chief Engineer" },
  { key: "karan", name: "Karan", role: "Junior Analyst" },
  { key: "nisha", name: "Nisha", role: "Client Liaison" },
  { key: "sam", name: "Sam", role: "Night Receptionist, ground floor" },
] as const;
export type Suspect = (typeof SUSPECTS)[number]["key"];
export const isSuspect = (v: unknown): v is Suspect => SUSPECTS.some((s) => s.key === v);

export const EVIDENCE = [
  { key: "door", name: "Door log", price: 30 },
  { key: "cab", name: "Cab receipt", price: 30 },
  { key: "gate", name: "Gate log", price: 40 },
  { key: "lift", name: "Lift log", price: 30 },
  { key: "courier", name: "Courier slip", price: 30 },
  { key: "printer", name: "Printer log", price: 40 },
  { key: "email", name: "Client email", price: 50 },
  { key: "vpn", name: "VPN log", price: 30 },
  { key: "tip", name: "Insider tip", price: 60 },
] as const;
export type EvidenceKey = (typeof EVIDENCE)[number]["key"];
export const isEvidence = (v: unknown): v is EvidenceKey => EVIDENCE.some((e) => e.key === v);
export const evidenceName = (k: string) => EVIDENCE.find((e) => e.key === k)?.name ?? k;

export const BUFFS = [
  { key: "shield", name: "Shield", price: 40, targeted: false, help: "Blocks the next Steal or Freeze against you." },
  { key: "freeze", name: "Freeze", price: 50, targeted: true, help: "A chosen rival can't use the shop for 2 minutes." },
  { key: "steal", name: "Steal", price: 60, targeted: true, help: "Takes 30 credits from a chosen rival (or all they have if less)." },
  { key: "spy", name: "Spy", price: 80, targeted: true, help: "Shows what a chosen rival has bought." },
  { key: "second", name: "Second chance", price: 100, targeted: false, help: "Allows one extra accusation if the first is wrong." },
] as const;
export type BuffKey = (typeof BUFFS)[number]["key"];
export const isBuff = (v: unknown): v is BuffKey => BUFFS.some((b) => b.key === v);

// One shop action. t_ms = Round 3 clock time (paused time excluded).
export type R3Event = { id: number; team_id: number; kind: "evidence" | BuffKey; item: string | null; target_id: number | null; t_ms: number };

export type Spied = { target: number; t: number; owned: EvidenceKey[]; shields: number; second: boolean };
export type TeamShop = { credits: number; owned: EvidenceKey[]; shields: number; second: boolean; frozenUntil: number; spies: Spied[] };
export type FeedItem = { t: number; kind: R3Event["kind"]; team: number; target: number | null; blocked: boolean; amount: number };

// Replays every shop action in insert order. This is the only source of credits, so two devices or two
// teams acting at once can't overspend: an action that can't be afforded at its turn is simply invalid.
export function replay(events: readonly R3Event[]) {
  const teams = new Map<number, TeamShop>();
  const team = (id: number) => {
    if (!teams.has(id)) teams.set(id, { credits: START_CREDITS, owned: [], shields: 0, second: false, frozenUntil: 0, spies: [] });
    return teams.get(id)!;
  };
  const bought: Record<string, number> = {};
  const invalid = new Map<number, string>(); // event id -> why
  const feed: FeedItem[] = [];
  const price = (key: string) => (EVIDENCE.find((e) => e.key === key)?.price ?? 0) + Math.min(PRICE_CAP, bought[key] ?? 0);

  for (const e of events) {
    const a = team(e.team_id);
    const cost = e.kind === "evidence" ? price(e.item ?? "") : (BUFFS.find((b) => b.key === e.kind)?.price ?? Infinity);
    const why =
      a.frozenUntil > e.t_ms
        ? "FROZEN"
        : e.kind === "evidence" && !isEvidence(e.item)
          ? "BAD ITEM"
          : e.kind === "evidence" && a.owned.includes(e.item as EvidenceKey)
            ? "ALREADY BOUGHT"
            : e.kind === "second" && a.second
              ? "YOU ALREADY HAVE A SECOND CHANCE"
              : BUFFS.find((b) => b.key === e.kind)?.targeted && (e.target_id === null || e.target_id === e.team_id)
                ? "PICK A RIVAL"
                : a.credits < cost
                  ? "NOT ENOUGH CREDITS"
                  : null;
    if (why) {
      invalid.set(e.id, why);
      continue;
    }
    a.credits -= cost;
    const item: FeedItem = { t: e.t_ms, kind: e.kind, team: e.team_id, target: e.target_id, blocked: false, amount: 0 };
    if (e.kind === "evidence") {
      a.owned.push(e.item as EvidenceKey);
      bought[e.item!] = (bought[e.item!] ?? 0) + 1;
    } else if (e.kind === "shield") a.shields++;
    else if (e.kind === "second") a.second = true;
    else {
      const t = team(e.target_id!);
      if ((e.kind === "freeze" || e.kind === "steal") && t.shields > 0) {
        t.shields--;
        item.blocked = true;
      } else if (e.kind === "freeze") t.frozenUntil = Math.max(t.frozenUntil, e.t_ms + FREEZE_MS);
      else if (e.kind === "steal") {
        item.amount = Math.min(STEAL_AMOUNT, t.credits);
        t.credits -= item.amount;
        a.credits += item.amount;
      } else if (e.kind === "spy") {
        a.spies.push({ target: e.target_id!, t: e.t_ms, owned: [...t.owned], shields: t.shields, second: t.second });
      }
    }
    feed.push(item);
  }
  return { team, teams, invalid, feed, price };
}

export type Accusation = {
  attempt: number;
  suspect: Suspect;
  reasons: Partial<Record<Suspect, string | null>>; // reason id per cleared suspect; null = "No reason"
  evidence: EvidenceKey[];
  stake: number;
  t_ms: number;
};
export type AnswerKey = { mole: Suspect; reasonCorrect: (id: string) => boolean; evidenceOk: (ticks: readonly EvidenceKey[]) => boolean };
export type R3Score = { correct: boolean; accusation: number; reasoning: number; evidence: number; stake: number; credits: number; total: number };

const r1 = (n: number) => Math.round(n * 10) / 10;

// Scores the team's final accusation (null = never accused). T = full round length incl. extensions.
export function scoreR3(final: Accusation | null, credits: number, T: number, key: AnswerKey, stakeOverride: number | null = null): R3Score {
  const creditPts = Math.min(15, r1(credits * 0.1));
  if (!final) return { correct: false, accusation: 0, reasoning: 0, evidence: 0, stake: 0, credits: creditPts, total: creditPts };
  const correct = final.suspect === key.mole;
  const frac = T > 0 ? Math.min(1, Math.max(0, final.t_ms / T)) : 1;
  const accusation = correct ? Math.round(100 - 10 * frac) : 0;
  const reasoning =
    8 *
    Object.entries(final.reasons).filter(([s, id]) => s !== final.suspect && id && key.reasonCorrect(id)).length;
  const evidence = correct && key.evidenceOk(final.evidence) ? 8 : 0;
  const stakeAmt = stakeOverride ?? final.stake;
  const stake = correct ? stakeAmt : -stakeAmt;
  return { correct, accusation, reasoning, evidence, stake, credits: creditPts, total: r1(accusation + reasoning + evidence + stake + creditPts) };
}
