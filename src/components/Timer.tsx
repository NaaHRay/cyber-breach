import { formatClock } from "@/lib/game";
import { Barber } from "./Barber";

// Countdown in Barber. Last minute: flips to the opposite mode and pulses
// (Ink on Paper pages; pass urgentMode="paper" when the page itself is Ink).
export function Timer({
  ms,
  size = 33,
  running,
  urgentMode = "ink",
}: {
  ms: number;
  size?: number | string;
  running: boolean;
  urgentMode?: "ink" | "paper";
}) {
  const urgent = ms > 0 && ms <= 60_000;
  // Scales with the digits: Barber's 3D shadow overhangs the glyphs to the right and below.
  const pad = (k: number) => (typeof size === "number" ? `${size * k}px` : `calc(${size} * ${k})`);
  return (
    <span
      className={urgent ? urgentMode : undefined}
      style={{
        display: "inline-block",
        padding: urgent ? `${pad(0.08)} ${pad(0.3)} ${pad(0.12)} ${pad(0.2)}` : undefined,
        animation: urgent && running ? "pulse 1s steps(2) infinite" : undefined,
      }}
      role="timer"
      aria-label={`Time left ${formatClock(ms)}${running ? "" : ", paused"}`}
    >
      <Barber size={size}>{formatClock(ms)}</Barber>
    </span>
  );
}
