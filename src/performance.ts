// Android tablets normally omit the Mobile token. A touch screen alone
// should not opt a large-screen device into the phone tier.
export function isAndroidPhone(ua: string) {
  return /Android/i.test(ua) && /Mobile/i.test(ua);
}
export const phone = isAndroidPhone(globalThis.navigator?.userAgent ?? "");
// Simulate sustained slow frames in 1/120 s collision steps. Discard
// background gaps instead of teleporting the player through hazards.
export const maxDelta = 1 / 12;
export function motionBudget(elapsed: number) {
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 0;
  return elapsed > 0.15 ? 1 / 30 : Math.min(maxDelta, elapsed);
}
export const phoneParticles = { dust: 6, sparks: 11, embers: 8 } as const;
