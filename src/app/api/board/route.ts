import { connection } from "next/server";
import { SOLUTION } from "@/data/round3";
import { loadRound3 } from "@/lib/round3-server";

// GET -> { board, feed, solution }   Public: the projector and the Results page.
// Round 3 points (and the solution) stay hidden until the host reveals or opens Results.

export type { FinalRow } from "@/lib/round3-server";

export async function GET() {
  await connection();
  try {
    const d = await loadRound3();
    const final = d.r3.phase === "reveal" || d.s.page === "results" || d.s.projector_results;
    return Response.json({
      board: final ? d.r3.finalBoard : d.r3.board,
      feed: d.r3.phase === "running" ? d.r3.feed.slice(0, 8) : [],
      solution: d.r3.phase === "reveal" ? SOLUTION : null,
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
