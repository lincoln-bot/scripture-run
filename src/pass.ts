import { config as c } from "./config.ts";

// Stay solid throughout the interaction, then dissolve at the runner's feet.
// Use distance so a pause freezes the fade and recycling needs no timer.
export function visibilityAfterPass(
  gap: number,
  speed: number,
  edge = c.hitDepth,
) {
  const t = Math.min(1, Math.max(0, (gap - edge) / (speed * c.passFade)));
  return 1 - t * t * (3 - 2 * t);
}
