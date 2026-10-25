import { connection } from "next/server";

// Server clock, so every screen counts the timer down against the same time.
export async function GET() {
  await connection(); // must run per request, never prerendered

  return Response.json({ now: Date.now() }, { headers: { "cache-control": "no-store" } });
}
