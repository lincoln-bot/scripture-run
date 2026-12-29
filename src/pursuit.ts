import { config as c } from "./config.ts";
import type { Phase } from "./session.ts";
function smooth(x: number) {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
}
// Negative means that the entire subtree, including its shadow casters, is hidden.
export function pursuit(
  phase: Phase,
  remaining: number,
  shield: number,
  revives: number,
  surge = 0,
) {
  // If a surge ends in a collision, close the remaining gap from
  // the current approach instead of sending the chaser offscreen.
  const start =
    surge > 0
      ? 0.82 * smooth(Math.min(surge, c.surgeSeconds - surge) / 0.55)
      : 0;
  switch (phase) {
    case "stumbling":
      return (
        start + (1 - start) * smooth((c.stumble - remaining) / c.surgeTime)
      );
    case "countdown":
    case "quiz":
      return 1;
    case "caught":
      return revives >= c.maxRevives
        ? start + (1 - start) * smooth((c.caught - remaining) / 0.44)
        : 1;
    case "running":
      if (surge > 0) return start;
      return shield > 0 ? smooth(shield / c.retreatTime) : -1;
    default:
      return -1;
  }
}
