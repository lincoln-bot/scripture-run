import { config as c } from "./config.ts";
export type Direction = -1 | 1;
export type Exit = Direction | 0; // zero is a T
function speedAt(d: number) {
  return Math.min(
    c.maxSpeed,
    Math.sqrt(c.startSpeed ** 2 + 2 * c.acceleration * d),
  );
}
function interval(d: number) {
  const seconds = c.turnMin + Math.random() * (c.turnMax - c.turnMin);
  const v = speedAt(d);
  const ramp = Math.min(seconds, (c.maxSpeed - v) / c.acceleration);
  return (
    v * ramp +
    0.5 * c.acceleration * ramp * ramp +
    (seconds - ramp) * c.maxSpeed
  );
}
function exits(): Exit {
  return (Math.floor(Math.random() * 3) - 1) as Exit;
}
export class Turns {
  // Track-space distances. Only the current junction and one lookahead are retained.
  start = -26;
  at = Math.max(124, interval(0));
  next = this.at + interval(this.at);
  exit = exits();
  choice: Exit = 0;
  missed = false;
  recovery = 0;
  get radius() {
    return Math.max(2.3, (speedAt(this.at) * c.turnSeconds) / 2);
  }
  get center() {
    return this.at + this.radius - this.recovery;
  }
  get end() {
    return this.next + Math.max(2.3, (speedAt(this.next) * c.turnSeconds) / 2);
  }
  accepts(direction: Direction) {
    return !this.exit || direction === this.exit;
  }
  steer(direction: Direction, d: number, v: number) {
    const lead = (this.at - d) / v;
    if (lead < 0 || lead > c.turnWindow + c.turnBuffer + 1e-8 || this.missed)
      return false;
    if (this.accepts(direction)) this.choice = direction;
    return true;
  }
  update(d: number, shield: number) {
    if (d < this.at) return true;
    if (!this.choice) {
      if (shield > 0) this.choice = this.exit || 1;
      else {
        this.missed = true;
        return false;
      }
    }
    if (d - this.center > 14) {
      this.start = this.center;
      this.at = this.next;
      this.next = this.at + interval(this.at);
      this.exit = exits();
      this.choice = 0;
      this.missed = false;
      this.recovery = 0;
    }
    return true;
  }
  recover(t: number) {
    this.choice = this.exit || 1;
    this.recovery = 2 * this.radius * Math.min(1, t);
  }
  clear(z: number) {
    return (
      Math.min(
        Math.abs(z - this.at),
        Math.abs(z - this.next),
        Math.abs(z - this.start),
      ) < c.turnClear
    );
  }
}
