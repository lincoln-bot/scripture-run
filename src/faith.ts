import type { Run, Row } from "./game.ts";
import type { Hero } from "./data/characters.ts";
import { config as c } from "./config.ts";

export const verses = [
  "Rejoice evermore. · 1 Thessalonians 5:16",
  "Let all your things be done with charity. · 1 Corinthians 16:14",
  "The Lord is my shepherd. · Psalm 23:1",
  "What time I am afraid, I will trust in thee. · Psalm 56:3",
  "Be strong and of a good courage. · Joshua 1:9",
];
export class FaithEvents {
  hero: Hero;
  charge = 0;
  remaining = 0;
  duration: number;
  scrolls = 0;
  torches = 0;
  smashed = 0;
  surge = 0;
  surgeAtCrash = 0;
  survivors = 0;
  private nextSurge = c.surgeInterval;
  private nextWarning = c.surgeInterval + 26;
  private warningCount = 0;
  private lastLane = -1;
  private nextScroll = c.scrollInterval - 70 + Math.random() * 100;
  private nextTorch = 220 + Math.random() * 380;
  private reload = 0;
  private rain = 0;
  shots = Array.from({ length: 6 }, () => ({ z: -1, lane: 0 }));
  constructor(hero: Hero) {
    this.hero = hero;
    this.duration = hero === "Deborah" || hero === "Nehemiah" ? 6 : 5;
  }
  get active() {
    return this.remaining > 0 ? this.hero : null;
  }
  get elapsed() {
    return this.duration - this.remaining;
  }
  get pace() {
    return this.active === "Deborah"
      ? 0.7
      : this.active === "Joseph"
        ? 1.18
        : this.active === "Elijah"
          ? 1.2
          : 1;
  }
  get magnetic() {
    return (
      this.active === "Peter" ||
      this.active === "Jonah" ||
      this.active === "Elijah"
    );
  }
  get intensity() {
    return Math.max(0, Math.min(1, this.remaining * 4, this.elapsed * 6));
  }
  get lift() {
    return (
      this.intensity *
      (this.active === "Elijah"
        ? 2.8
        : this.active === "Peter"
          ? 0.9
          : this.active === "Jonah"
            ? 1.55
            : 0)
    );
  }
  collect() {
    if (!this.remaining) this.charge = Math.min(c.chargeCoins, this.charge + 1);
  }
  activate() {
    if (this.charge < c.chargeCoins || this.remaining) return false;
    this.charge = this.reload = this.rain = 0;
    this.remaining = this.duration;
    return true;
  }
  // Reserve three consecutive rows before they enter view. Never combine
  // a surge strip with an ordinary obstruction or a moving barrel.
  decorate(row: Row) {
    if (row.z >= this.nextWarning) {
      const lane =
        this.lastLane < 0
          ? Math.floor(Math.random() * 3)
          : (this.lastLane + 1 + Math.floor(Math.random() * 2)) % 3;
      this.lastLane = lane;
      row.blocks.fill(null);
      row.blocks[lane] = "pillar";
      row.warning = lane;
      row.power = null;
      row.trail = (lane + 1) % 3;
      row.arc = row.ramp = false;
      row.rolling = -1;
      if (++this.warningCount === 3) {
        this.warningCount = 0;
        this.nextWarning += c.surgeInterval;
      }
      return;
    }
    if (!row.blocks.includes(null) || row.ramp || row.power || row.rolling >= 0)
      return;
    if (row.z >= this.nextScroll) {
      row.relic = "scroll";
      this.nextScroll += c.scrollInterval + Math.random() * 120 - 60;
    } else if (row.z >= this.nextTorch) {
      row.relic = "torch";
      this.nextTorch = row.z + 320 + Math.random() * 500;
    }
    if (row.relic) {
      row.trail = row.blocks.indexOf(null);
      row.arc = false;
    }
  }
  cancelSurge(rows: Row[]) {
    if (!this.surge) return;
    this.surgeAtCrash = this.surge;
    this.surge = 0;
    if (this.nextWarning < this.nextSurge) {
      this.nextWarning = this.nextSurge + 26;
      this.warningCount = 0;
    }
    for (const row of rows)
      if (row.warning >= 0) {
        row.blocks.fill(null);
        row.warning = -1;
      }
  }
  tick(run: Run, dt: number) {
    this.surgeAtCrash = 0;
    if (run.distance >= this.nextSurge) {
      this.nextSurge += c.surgeInterval;
      this.surge = c.surgeSeconds;
    } else if (this.surge > 0) {
      this.surge -= dt;
      if (this.surge < 1e-8) {
        this.surge = 0;
        this.survivors++;
        run.coins += 500;
      }
    }
    if (!this.remaining) return;
    this.remaining -= dt;
    if (this.remaining < 1e-8) {
      this.remaining = 0;
      for (const shot of this.shots) shot.z = -1;
      return;
    }
    if (this.hero === "Esther") {
      this.rain += dt;
      if (this.rain >= 0.24) {
        run.coins++;
        this.rain -= 0.24;
      }
    }
    if (this.hero !== "David") return;
    this.reload -= dt;
    if (this.reload <= 0) {
      for (const shot of this.shots)
        if (shot.z < 0) {
          shot.z = run.distance;
          shot.lane = run.lane + 1;
          break;
        }
      this.reload += 0.16;
    }
    for (const shot of this.shots) {
      if (shot.z < 0) continue;
      const prev = shot.z;
      shot.z += dt * 82;
      for (const row of run.rows) {
        if (
          row.z < prev - c.hitDepth ||
          row.z > shot.z + c.hitDepth ||
          !row.blocks[shot.lane]
        )
          continue;
        row.blocks[shot.lane] = null;
        this.smashed++;
        run.bonus += 25;
        shot.z = -1;
        break;
      }
      if (shot.z > run.distance + 42) shot.z = -1;
    }
  }
  interact(run: Run, row: Row, d: number, lateral: number) {
    if (row.relic && Math.abs(d) < c.powerReach && lateral < c.powerReach) {
      if (row.relic === "torch") this.torches++;
      else {
        this.scrolls++;
        run.coins += 100;
      }
      row.relic = null;
    }
    if (!this.remaining || d < -c.hitDepth) return;
    const name = this.hero;
    if (name === "Solomon" && d <= 65) {
      for (let i = 0; i < 3; i++)
        if (row.blocks[i]) {
          row.blocks[i] = null;
          row.gold |= 1 << i;
          this.smashed++;
        }
      return;
    }
    if (name === "Ruth" && !row.harvest && d >= 0 && d <= 36) {
      row.harvest = true;
      // Exclude any ranks already behind the runner when the power fires.
      row.gold = d > 6 ? 511 : d > 3 ? 63 : 7;
      return;
    }
    if (name === "Joseph" && d <= run.velocity * 0.29) {
      const lane = run.lane + 1,
        obstacle = row.blocks[lane];
      if (!obstacle) return;
      const open = row.blocks.indexOf(null);
      if (open !== -1 && d > c.hitDepth)
        run.act(open < lane ? "left" : "right");
      else if (obstacle === "arch" || obstacle === "banner") {
        if (!run.slide && !run.drop) run.act("slide");
      } else if (
        obstacle !== "pillar" &&
        run.air < 0 &&
        d <= run.velocity * c.rise
      )
        run.act("jump");
      if (d <= c.hitDepth) row.bypassed |= 1 << lane;
      return;
    }
    const sweep =
      (name === "Moses" && d <= Math.min(48, 2 + this.elapsed * 100)) ||
      (name === "Daniel" && d < 18) ||
      (name === "Gideon" && d < 4) ||
      (name === "Nehemiah" && d <= 1.45);
    if (run.faith > 0 && d <= c.hitDepth) return;
    const contact =
      name === "Samson" ||
      name === "Paul" ||
      name === "Peter" ||
      name === "Jonah" ||
      name === "Elijah";
    if (
      !sweep &&
      !(name === "Joshua" && d <= 60) &&
      !(contact && d <= c.hitDepth)
    )
      return;
    for (let lane = 0; lane < 3; lane++) {
      const k = row.blocks[lane];
      if (!k) continue;
      if (name === "Joshua" && k !== "pillar" && k !== "arch") continue;
      if (contact && Math.abs(run.x - (lane - 1) * c.lane) > c.hitWidth)
        continue;
      if (name === "Peter" && k !== "cart" && k !== "barrel") continue;
      // Gliding heroes pass above the mesh. Keep it rendered until it
      // retracts, even when the power expires partway across the hitbox.
      if (name === "Peter" || name === "Elijah" || name === "Jonah") {
        row.bypassed |= 1 << lane;
        continue;
      }
      if (name === "Paul") run.coins += 25;
      row.blocks[lane] = null;
      this.smashed++;
    }
  }
}
