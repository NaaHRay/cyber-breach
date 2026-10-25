// number: what the host tells the team. nameSet: has the team (or admin) picked its leaderboard name yet?
export type Team = { number: number; name: string; nameSet: boolean; members: string[] };

// Internal id column kept from the first schema; nothing user-facing reads it.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // keep in sync with scripts/seed-teams.mjs
export const CODE_LENGTH = 5;

export const MAX_MEMBERS = 3;
export const MAX_TEAM_NAME = 24; // fits the projector leaderboard

export const defaultTeamName = (number: number) => `Team ${number}`;

export const cleanName = (s: unknown, max = 40) =>
  typeof s === "string" ? s.trim().replace(/\s+/g, " ").slice(0, max) : "";

// "7", " 07 ", "team 7", "#7" -> 7
export const parseTeamNumber = (s: unknown) => {
  const m = typeof s === "string" ? s.match(/\d+/) : null;
  const n = m ? Number(m[0]) : NaN;
  return Number.isInteger(n) && n > 0 && n < 10000 ? n : null;
};
