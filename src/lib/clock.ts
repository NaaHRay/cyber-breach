// Admin "SET" box: "7" -> 7 min, "7:30" -> 7 min 30 s, "90s" -> 90 s, "1.5" -> 90 s. null if unreadable.
export function parseClock(s: string): number | null {
  const t = s.trim().toLowerCase();
  let m = t.match(/^(\d{1,3}):([0-5]?\d)$/);
  if (m) return (Number(m[1]) * 60 + Number(m[2])) * 1000;
  m = t.match(/^(\d{1,4})\s*s$/);
  if (m) return Number(m[1]) * 1000;
  m = t.match(/^(\d{1,3}(?:\.\d+)?)\s*m?$/);
  if (m) return Math.round(Number(m[1]) * 60) * 1000;
  return null;
}
