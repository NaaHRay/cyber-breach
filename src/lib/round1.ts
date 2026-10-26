// Round 1 timing and scoring. Pure: no answers, no I/O. Checked by scripts/round1.test.mjs.
//
// Levels open one at a time. Level 1 opens at the round start; level N+1 opens the moment
// level N is solved or runs out of time. Score per solved level = 100 - 20 * (used / limit),
// minus the level's paid clue if the team bought it (never below 0). When the round timer hits 0
// (endAt) every open level closes.

export type LevelStatus = "solved" | "open" | "timeout" | "locked";

export type LevelState = {
  level: number; // 1-based
  status: LevelStatus;
  openAt: number | null; // ms epoch; null while locked
  closeAt: number | null; // solved time, or open + limit
  points: number; // 0 unless solved
};

export type TeamRound1 = {
  levels: LevelState[];
  current: number | null; // 1-based level being played, null when not started or finished
  total: number;
  solved: number;
  finishedAt: number | null; // when the last level closed
};

// Must sort to the same place as the server's answer: ignore case, spaces and punctuation.
export const normalizeAnswer = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const levelPoints = (usedMs: number, limitMs: number) =>
  Math.round((100 - 20 * Math.min(1, Math.max(0, usedMs / limitMs))) * 10) / 10;

// solvedAt[i]: time of the team's first correct answer for level i+1 (null if none).
// cost[i]: paid clue taken off level i+1 if solved (0 if none bought).
export function teamRound1(
  startedAt: number | null,
  limits: readonly number[],
  solvedAt: (number | null)[],
  now: number,
  cost: readonly number[] = [],
  endAt: number | null = null,
): TeamRound1 {
  const levels: LevelState[] = [];
  let openAt = startedAt;
  let current: number | null = null;
  let finishedAt: number | null = null;

  limits.forEach((limit, i) => {
    const level = i + 1;
    if (openAt === null || openAt > now) {
      levels.push({ level, status: "locked", openAt: null, closeAt: null, points: 0 });
      openAt = null;
      return;
    }
    const deadline = Math.min(openAt + limit, endAt ?? Infinity);
    const s = solvedAt[i];
    if (s !== null && s !== undefined && s >= openAt && s <= deadline) {
      levels.push({ level, status: "solved", openAt, closeAt: s, points: Math.max(0, Math.round((levelPoints(s - openAt, limit) - (cost[i] ?? 0)) * 10) / 10) });
      openAt = s;
    } else if (now < deadline) {
      levels.push({ level, status: "open", openAt, closeAt: deadline, points: 0 });
      current = level;
      openAt = null; // later levels stay locked
    } else {
      levels.push({ level, status: "timeout", openAt, closeAt: deadline, points: 0 });
      openAt = deadline;
    }
  });

  if (startedAt !== null && levels.every((l) => l.status === "solved" || l.status === "timeout")) {
    finishedAt = levels.at(-1)!.closeAt;
  }
  const solvedLevels = levels.filter((l) => l.status === "solved");
  const total = Math.round(solvedLevels.reduce((n, l) => n + l.points, 0) * 10) / 10;
  return { levels, current, total, solved: solvedLevels.length, finishedAt };
}

export type RankRow = { total: number; wrong: number; finishedAt: number | null; paid: number };

// Ranking: higher total, then fewer wrong answers, then earlier finish (still playing sorts last), then fewer paid clues.
export const compareRank = (a: RankRow, b: RankRow) =>
  b.total - a.total || a.wrong - b.wrong || (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity) || a.paid - b.paid;
