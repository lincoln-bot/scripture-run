import { config as c } from "./config.ts";
export type Action = "left" | "right" | "jump" | "slide";
export const kinds = ["barrel", "cart", "arch", "banner", "pillar"] as const;
export type Kind = (typeof kinds)[number];
export type Row = {
  z: number;
  blocks: (Kind | null)[];
  trail: number;
  coins: number;
};
export function generate(n: number): Row {
  const z = c.firstRow + n * c.rowSpacing;
  const intro: (Kind | null)[][] = [
    [null, "barrel", null],
    ["pillar", "banner", null],
    [null, "pillar", "pillar"],
    ["cart", null, "pillar"],
    ["arch", "pillar", null],
  ];
  const blocks =
    intro[n] ??
    Array.from(
      { length: 3 },
      () => kinds[Math.floor(Math.random() * kinds.length)],
    );
  const free = Math.floor(Math.random() * 3);
  if (n >= intro.length) {
    blocks[free] = null;
    if (Math.random() < 0.25) blocks[(free + 1) % 3] = null;
  }
  return { z, blocks, trail: [1, 1, 0, 0, 0][n] ?? free, coins: 0 };
}
export class Run {
  rows = Array.from({ length: 6 }, (_, i) => generate(i));
  next = 6;
  distance = 0;
  speed = c.startSpeed;
  coins = 0;
  x = 0;
  y = 0;
  lane = 0;
  from = 0;
  move = 0;
  air = -1;
  slide = 0;
  drop = 0;
  dropHeight = 0;
  shield = 0;
  hit: Kind | null = null;
  queue: { action: Action; left: number }[] = [];
  input(action: Action) {
    this.queue.push({ action, left: c.buffer });
  }
  act(action: Action) {
    if (action === "left" || action === "right") {
      if (this.move > 0) return false;
      this.from = this.x;
      this.lane = Math.max(
        -1,
        Math.min(1, this.lane + (action === "left" ? -1 : 1)),
      );
      if (this.lane * c.lane !== this.from) this.move = c.laneSeconds;
    } else if (action === "jump") {
      if (this.air >= 0 || this.drop > 0) return false;
      this.slide = 0;
      this.air = 0;
    } else {
      if (this.air >= 0) {
        this.dropHeight = this.y;
        this.drop = c.drop;
        this.air = -1;
      }
      this.slide = c.slide;
    }
    return true;
  }
  advance(seconds: number) {
    while (seconds > 1e-9 && !this.hit) {
      const dt = Math.min(c.step, seconds);
      this.tick(dt);
      seconds -= dt;
    }
  }
  tick(dt: number) {
    for (let i = 0; i < this.queue.length;) {
      const q = this.queue[i];
      if (this.act(q.action) || (q.left -= dt) <= 0) this.queue.splice(i, 1);
      else i++;
    }
    this.shield = Math.max(0, this.shield - dt);
    this.speed = Math.min(c.maxSpeed, this.speed + c.acceleration * dt);
    this.distance += this.speed * dt;
    this.move = Math.max(0, this.move - dt);
    const t = 1 - this.move / c.laneSeconds;
    this.x = this.from + (this.lane * c.lane - this.from) * t * t * (3 - 2 * t);
    this.slide = Math.max(0, this.slide - dt);
    if (this.drop > 0) {
      this.drop = Math.max(0, this.drop - dt);
      this.y = (this.dropHeight * this.drop) / c.drop;
    } else if (this.air >= 0) {
      this.air += dt;
      this.y =
        c.height *
        (1 -
          ((this.air - c.rise) / (this.air < c.rise ? c.rise : c.fall)) ** 2);
      if (this.air >= c.rise + c.fall - 1e-9) {
        this.air = -1;
        this.y = 0;
      }
    }
    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i],
        d = row.z - this.distance;
      if (d < -10) {
        this.rows[i] = generate(this.next++);
        continue;
      }
      if (Math.abs(this.x - (row.trail - 1) * c.lane) < c.pickup) {
        for (let j = 0; j < 6; j++)
          if (
            !(row.coins & (1 << j)) &&
            Math.abs(d - 5 - j * 1.85) < c.pickup
          ) {
            row.coins |= 1 << j;
            this.coins++;
          }
      }
      if (this.shield > 0 || Math.abs(d) > c.hitDepth) continue;
      row.blocks.forEach((k, l) => {
        if (!k || Math.abs(this.x - (l - 1) * c.lane) > c.hitWidth) return;
        if (
          k === "pillar" ||
          (k === "cart" || k === "barrel"
            ? this.y < c.clearance
            : this.slide <= 0 || this.y > 0.1)
        )
          this.hit = k;
      });
    }
  }
}
