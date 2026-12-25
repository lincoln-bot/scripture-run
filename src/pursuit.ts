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
) {
  switch (phase) {
    case "stumbling":
      return smooth((c.stumble - remaining) / c.surgeTime);
    case "countdown":
    case "quiz":
      return 1;
    case "caught":
      return revives >= c.maxRevives
        ? smooth((c.caught - remaining) / 0.44)
        : 1;
    case "running":
      return shield > 0 ? smooth(shield / c.retreatTime) : -1;
    default:
      return -1;
  }
}
