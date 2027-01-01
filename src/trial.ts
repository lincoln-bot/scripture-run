import type { Run, Row } from "./game.ts";
import { config as c } from "./config.ts";

export const INCOMING_TRIAL = "INCOMING_TRIAL";
const messages = ["⚠ TEMPTATION COMING! JUMP!", "⚠ TRIAL AHEAD! JUMP!"];
// Leave enough room for a full warning, an accelerated hero and a landing.
// Schedule in course metres, but simulate the moving hazard in local space.
export const stagger = 0.52;
const reserveAhead = Math.max(
  c.trialSpeed * c.trialWarning,
  c.speedLimit * (c.trialWarning + stagger + c.rise + c.fall + 0.25),
);
const surgeClear = c.speedLimit * c.surgeSeconds + 24;

export class IncomingTrial {
  readonly kind = INCOMING_TRIAL;
  next = c.trialFirst + Math.random() * 40;
  active = false;
  double = false;
  private alternate = false;
  // The first front closes two lanes until the low second front passes.
  get gateZ() {
    return Math.min(0, this.z + stagger * c.trialSpeed);
  }
  get hint() {
    if (!this.double || this.remaining <= stagger) return this.label;
    return this.lane === 0
      ? "⚠ CENTER · THEN JUMP!"
      : this.lane < 0
        ? "← LEFT · THEN JUMP!"
        : "RIGHT → THEN JUMP!";
  }
  remaining = 0;
  lane = 0;
  label = "";
  cleared = 0;
  reward = 0;
  private jumped = false;
  get z() {
    return -this.remaining * c.trialSpeed;
  }
  reserve(row: Row) {
    const offset = row.z - this.next;
    if (offset < -c.flight - 2 || offset > reserveAhead) return false;
    row.blocks.fill(null);
    row.power = null;
    row.ramp = row.arc = false;
    row.rolling = -1;
    return true;
  }
  private schedule(distance: number) {
    this.next = distance + c.trialInterval + Math.random() * 90;
    // Skip surge territory arithmetically, never retry random placements.
    const phase = this.next % c.surgeInterval;
    if (phase < surgeClear) this.next += surgeClear - phase;
    else if (phase + reserveAhead + 15 >= c.surgeInterval)
      this.next += c.surgeInterval - phase + surgeClear;
  }
  cancel() {
    this.active = this.jumped = false;
    this.reward = this.remaining = 0;
  }
  tick(r: Run, dt: number) {
    this.reward = Math.max(0, this.reward - dt);
    if (!this.active) {
      if (r.distance < this.next) return;
      const skipped = r.distance - this.next > 1;
      this.schedule(r.distance);
      if (skipped || r.hit || r.events.surge || !r.rows.length || r.launch >= 0)
        return;
      // A restored run or an edited track may not have reserved this window.
      for (const row of r.rows) {
        const gap = row.z - r.distance;
        if (
          gap >= -c.hitDepth &&
          gap < reserveAhead - 1 &&
          (row.ramp || row.blocks[0] || row.blocks[1] || row.blocks[2])
        )
          return;
      }
      this.active = true;
      this.jumped = false;
      this.remaining = c.trialWarning;
      this.double = r.distance > 800 && (this.alternate = !this.alternate);
      this.lane = r.lane;
      if (this.double) {
        this.remaining += stagger;
        this.lane = r.lane === 0 ? (Math.random() < 0.5 ? -1 : 1) : 0;
      }
      this.label = messages[Math.floor(Math.random() * messages.length)];
      return;
    }
    this.remaining -= dt;
    const outside =
      this.double && Math.abs(r.x - this.lane * c.lane) > c.lane * 0.5;
    if (r.events.active === "Joseph") {
      if (outside && this.remaining > 0.35)
        r.act(r.lane < this.lane ? "right" : "left");
      else if (this.remaining <= c.rise && r.air < 0) r.act("jump");
    }
    const gateHit = outside && this.gateZ >= -c.hitDepth;
    if (!gateHit && this.z < -c.hitDepth) return;
    if (this.z > c.hitDepth) {
      this.active = false;
      if (this.jumped) {
        this.cleared++;
        this.reward = 1.1;
        r.bonus += c.trialPoints;
      }
      return;
    }
    if (!this.double && Math.abs(r.x - this.lane * c.lane) > c.hitWidth) return;
    if (!gateHit && r.air >= 0 && r.launch < 0 && r.y >= c.clearance) {
      this.jumped = true;
      return;
    }
    this.active = false;
    if (r.faith > 0) {
      r.smash();
      return;
    }
    const power = r.events.active;
    if (
      r.shield > 0 ||
      r.events.lift >= c.clearance ||
      power === "Joseph" ||
      power === "Nehemiah" ||
      power === "Solomon" ||
      power === "Samson" ||
      power === "Gideon" ||
      power === "Moses" ||
      power === "Daniel" ||
      power === "Joshua"
    )
      return;
    if (power === "Paul") {
      r.coins += 25;
      return;
    }

    r.hit = INCOMING_TRIAL;
  }
}
