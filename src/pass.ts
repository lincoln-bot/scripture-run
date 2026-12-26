import { config as c } from "./config.ts";

// Only move scenery after the collision or pickup interval. The distance
// clock freezes while paused and resets automatically on recycled rows.
export function passProgress(gap: number, speed: number, edge = c.hitDepth) {
  const t = Math.min(1, Math.max(0, (gap - edge) / (speed * c.retractSeconds)));
  return 1 - (1 - t) ** 3;
}
