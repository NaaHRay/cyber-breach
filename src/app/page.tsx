"use client";

import { LINK_TEXT, Shell } from "@/components/Shell";
import { Timer } from "@/components/Timer";
import { PAGES, remainingMs } from "@/lib/game";
import { useGameState, useServerNow } from "@/lib/use-game-state";
import { useReportPresence } from "@/lib/use-presence";
import { useTeam } from "@/lib/use-team";
import { Join } from "@/screens/Join";
import { Joined } from "@/screens/Joined";
import { Round1 } from "@/screens/Round1";
import { Round2 } from "@/screens/Round2";
import { Round3 } from "@/screens/Round3";
import { Results } from "@/screens/Results";
import { Waiting } from "@/screens/Waiting";
import { Landing } from "@/screens/Landing";

const Splash = ({ text }: { text: string }) => (
  <div className="ink" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
    <p className="label" role="status">
      {text}
    </p>
  </div>
);

// Participant screen. No navigation of its own: it shows whatever game_state.page says.
export default function Play() {
  const { state, link } = useGameState();
  const { team, joined, leave } = useTeam();
  const now = useServerNow();
  const joinedTeam = team && team !== "loading" ? team : null;
  useReportPresence(joinedTeam?.number ?? null, joinedTeam ? (state?.page ?? null) : null);

  if (!state) return <Splash text={link === "unconfigured" ? "NOT CONNECTED · SET SUPABASE ENV" : "CONNECTING…"} />;
  if (state.page === "landing") return <Landing status={LINK_TEXT[link]} />;
  if (team === "loading") return <Splash text="CHECKING TEAM…" />;
  // Anyone without a team joins first, then lands on whatever page the host is showing.
  if (!team) return <Join onJoined={joined} />;

  const page = PAGES.find((p) => p.id === state.page) ?? PAGES[0];
  const ms = remainingMs(state, now);
  const running = !!state.timer_ends_at;
  const timer = <Timer ms={ms} running={running} />;
  const notice = (
    <>
      {state.broadcast && (
        <p className="ink" role="alert" style={{ padding: "8px 16px", marginBottom: 24 }}>
          {state.broadcast}
        </p>
      )}
      {state.paused && (
        <p className="heading" role="status" style={{ marginBottom: 24 }}>
          PAUSED
        </p>
      )}
    </>
  );

  if (state.page === "round1") {
    return <Round1 team={team} link={link} startedAt={state.round1_started_at} now={now} notice={notice} />;
  }
  if (state.page === "round2") {
    return <Round2 team={team} link={link} state={state} now={now} notice={notice} />;
  }
  if (state.page === "round3") {
    return <Round3 team={team} link={link} state={state} now={now} notice={notice} />;
  }

  if (state.page === "waiting") {
    return (
      <Shell mode="ink" round="" team={team.name} members={team.members.length} link={link}>
        {state.broadcast && (
          <p className="paper" role="alert" style={{ padding: "8px 16px", marginBottom: 24 }}>
            {state.broadcast}
          </p>
        )}
        <Waiting
          teamName={team.name}
          nextRound={state.next_round}
          ms={ms}
          running={running}
          // RESET puts remaining back to duration exactly; anything else (incl. +1 MIN past it) means "in use".
          started={running || state.timer_remaining_ms !== state.timer_duration_ms}
        />
      </Shell>
    );
  }

  return (
    <Shell round={page.round} timer={timer} team={team.name} members={team.members.length} link={link}>
      {notice}
      {state.page === "join" ? (
        <Joined team={team} onLeave={leave} />
      ) : (
        <Results team={team} />
      )}
    </Shell>
  );
}
