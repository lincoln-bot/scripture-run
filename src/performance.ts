// Android tablets normally omit the Mobile token. A touch screen alone
// should not opt a large-screen device into the phone tier.
export function isAndroidPhone(ua: string) {
  return /Android/i.test(ua) && /Mobile/i.test(ua);
}
export const phone = isAndroidPhone(globalThis.navigator?.userAgent ?? "");
export const maxDelta = 0.033;

// A real 30 Hz frame is 33.333 ms. Keep the fractional millisecond and
// small scheduling jitter while dropping long stalls. Run.advance subdivides
// this budget into steps of at most 1/120 s before moving anything.
export function motionBudget(elapsed: number) {
  return Math.min(1 / 30, Math.max(0, elapsed));
}
export const phoneParticles = { dust: 6, sparks: 11, embers: 8 } as const;
