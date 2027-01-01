import { IncomingTrial, INCOMING_TRIAL } from "./trial.ts";
import { FaithEvents } from "./faith.ts";
import type { Hero } from "./data/characters.ts";
import { config as c } from "./config.ts";
export type Action = "left" | "right" | "jump" | "slide";
export const kinds = ["barrel", "cart", "arch", "banner", "pillar"] as const;
export type Kind = (typeof kinds)[number];
export const powers = ["magnet", "faith", "blessing"] as const;
export type Power = (typeof powers)[number];
export type Row = {
  gold: number;
  harvest: boolean;
  bypassed: number;
  warning: number;
  relic: "torch" | "scroll" | null;
  ramp: boolean;
  rolling: number;
  dodged: boolean;
  power: Power | null;
  missed: number;
  pulling: number;
  // Course marker in JS double precision. Only the difference to distance goes to the GPU.
  z: number;
  blocks: (Kind | null)[];
  trail: number;
  coins: number;
  arc: boolean;
};
export const coinsPerRow = 9;
const intro: (Kind | null)[][] = [
  [null, "barrel", null],
  ["pillar", "banner", null],
  [null, "pillar", "pillar"],
  ["cart", null, "pillar"],
  ["arch", "pillar", null],
];
// The opening stays repeatable. Each later group has a clear stretch,
// then alternates light and dense rows. Full rows have a shared jump or slide solution.
export function generate(n: number, z = c.firstRow + n * c.rowSpacing): Row {
  return recycle(
    {
      z,
      gold: 0,
      harvest: false,
      bypassed: 0,
      warning: -1,
      relic: null,
      ramp: false,
      rolling: -1,
      dodged: false,
      power: null,
      missed: 0,
      pulling: 0,
      blocks: [null, null, null],
      coins: 0,
      arc: false,
      trail: 1,
    },
    n,
    z,
  );
}
function isLow(k: Kind | null) {
  return k === "cart" || k === "barrel";
}
function recycle(row: Row, n: number, z: number) {
  row.gold = 0;
  row.harvest = false;
  row.z = z;
  row.warning = -1;
  row.bypassed = 0;
  row.relic = null;
  row.coins = row.missed = row.pulling = 0;
  row.power = null;
  row.ramp = row.dodged = false;
  row.rolling = -1;
  const blocks = row.blocks;
  if (n < intro.length) {
    for (let i = 0; i < 3; i++) blocks[i] = intro[n][i];
    row.trail = n < 2 ? 1 : 0;
    if (n === 2) row.power = "magnet";
    row.arc = n === 0 || n === 3;
    return row;
  }
  blocks.fill(null);
  const beat = (n - intro.length) % (c.busyRows + c.restRows);

  // Shields require jumping for the pickup. Other gifts stay on open rows.
  if (beat === 0)
    row.power =
      powers[
        (1 + (n - intro.length) / (c.busyRows + c.restRows)) % powers.length
      ];
  const open = Math.floor(Math.random() * 3);
  let trail = open;
  if (beat >= c.restRows) {
    const a = (open + 1) % 3,
      b = (open + 2) % 3;
    blocks[a] = kinds[Math.floor(Math.random() * kinds.length)];
    if (beat > c.restRows && Math.random() < 0.78)
      blocks[b] = kinds[Math.floor(Math.random() * kinds.length)];
    const jump = blocks.findIndex(isLow);
    if (jump >= 0 && Math.random() < 0.7) trail = jump;
  }
  // The harder barrel variant closes the other lanes below.
  if (n % 12 === 6 || n % 12 === 2) {
    blocks.fill(null);
    row.rolling = (open + 1) % 3;
    blocks[row.rolling] = "barrel";
    trail = open;
  } else if (rampRow(n)) {
    blocks.fill(null);
    row.ramp = true;
    trail = open;
  }
  if (row.power === "faith") {
    blocks[trail] = "cart";
  } else if (n >= 15 && n % 12 === 3) {
    blocks.fill("cart");
  } else if (n >= 16 && n % 12 === 4) {
    blocks.fill("arch");
  } else if (n >= 18 && n % 12 === 6) {
    blocks.fill("pillar");
    trail = row.rolling;
    blocks[trail] = "barrel";
  }
  row.trail = trail;
  row.arc = blocks[trail] === "cart" || blocks[trail] === "barrel";
  return row;
}
function rampRow(n: number) {
  return n % 12 === 9;
}
export function barrelX(row: Row, ahead: number) {
  const end = (row.rolling - 1) * c.lane;
  const t = Math.max(0, Math.min(1, (ahead - 3) / 15));
  return end + (row.rolling === 0 ? 1 : -1) * c.lane * t * t * (3 - 2 * t);
}
function rampLift(distance: number) {
  const t = distance / c.flight;
  return Math.max(0, 4 * c.rampHeight * t * (1 - t));
}
// The same track-space coordinates drive pickup tests and rendering.
export function coinLead(row: Row, i: number) {
  if (row.ramp) return (-(i + 1) * c.flight) / (coinsPerRow + 1);
  return ((row.arc ? 6 : 8) - i) * c.coinSpacing;
}
export function coinLift(row: Row, lead: number) {
  if (row.ramp) return rampLift(-lead);
  const k = row.blocks[row.trail];
  if (k !== "cart" && k !== "barrel") return 0;
  const v = Math.min(
    c.maxSpeed,
    Math.sqrt(c.startSpeed ** 2 + 2 * c.acceleration * row.z),
  );
  return (
    c.height *
    Math.max(0, 1 - (lead / (v * (lead >= 0 ? c.rise : c.fall))) ** 2)
  );
}
export function spacing(n: number) {
  if (rampRow(n - 1)) return c.rowSpacing + c.flight;
  if (n >= 16 && n % 12 === 4) return 20;
  if (n <= intro.length) return c.rowSpacing;
  // Allow two full lateral moves plus a buffer even at the speed cap.
  const minimum =
    c.speedLimit * (2 * c.laneSeconds + c.buffer) + 2 * c.hitDepth;
  return Math.max(minimum, 16 + (Math.random() * 2 - 1) * c.spacingVariation);
}
export class Run {
  readonly trial = new IncomingTrial();
  events: FaithEvents;
  constructor(hero: Hero = "David") {
    this.events = new FaithEvents(hero);
  }
  get velocity() {
    return Math.min(c.speedLimit, this.speed * this.events.pace);
  }

  rows = Array.from({ length: 6 }, (_, i) => generate(i));
  next = 6;
  farthest = this.rows[this.rows.length - 1].z;
  closeCalls = 0;
  laneAge = Infinity;
  launch = -1;
  streak = 0;
  bonus = 0;
  magnet = 0;
  faith = 0;
  shields = 1;
  pickups = 0;
  private treasury = 0;
  get magnetRange() {
    return this.events.hero === "Ruth" ? c.magnetRange * 1.4 : c.magnetRange;
  }
  smash() {
    this.shatters++;
    this.bonus += 100;
  }
  private collectCoin(base: number) {
    this.pickups++;
    this.streak++;
    this.events.collect();
    let value =
      base *
      (this.blessing > 0 ? 2 : 1) *
      (this.events.active === "Esther" ? 3 : 1);
    if (this.events.hero === "Solomon") {
      this.treasury += value;
      value += Math.floor(this.treasury / 4);
      this.treasury %= 4;
    }
    this.coins += value;
    this.bonus += (this.multiplier - 1) * c.coinPoints * value;
  }
  blessing = 0;
  activations = 0;
  shatters = 0;
  get multiplier() {
    return Math.min(
      c.maxMultiplier,
      1 + Math.floor(this.streak / c.streakStep),
    );
  }
  get score() {
    return Math.floor(this.distance) + this.coins * c.coinPoints + this.bonus;
  }
  pickupY = 0;
  landings = 0;
  jumps = 0;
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
  hit: Kind | typeof INCOMING_TRIAL | null = null;
  queue: { action: Action; left: number }[] = [];
  // Reuse input slots and compact the short queue in place. Splice would
  // construct a discarded array on every buffered action.
  private slots = Array.from({ length: 16 }, () => ({
    action: "jump" as Action,
    left: 0,
  }));
  private removeInput(i: number) {
    const slot = this.queue[i];
    for (let j = i + 1; j < this.queue.length; j++)
      this.slots[j - 1] = this.queue[j - 1] = this.queue[j];
    this.queue.pop();
    this.slots[this.queue.length] = slot;
  }
  input(action: Action) {
    // A deliberate drop supersedes an earlier queued jump.
    if (action === "slide" && this.air >= 0) {
      for (let i = this.queue.length - 1; i >= 0; i--)
        if (this.queue[i].action === "jump") this.removeInput(i);
    }
    if (this.queue.length === this.slots.length) this.removeInput(0);
    const slot = this.slots[this.queue.length];
    slot.action = action;
    slot.left = c.buffer;
    this.queue.push(slot);
  }
  act(action: Action) {
    if (action === "left" || action === "right") {
      if (this.move > 0) return false;
      this.from = this.x;
      this.lane = Math.max(
        -1,
        Math.min(1, this.lane + (action === "left" ? -1 : 1)),
      );
      if (this.lane * c.lane !== this.from) {
        this.move = c.laneSeconds;
        this.laneAge = 0;
      }
    } else if (action === "jump") {
      if (this.air >= 0 || this.drop > 0) return false;
      this.slide = 0;
      this.air = 0;
      this.jumps++;
    } else {
      if (this.air >= 0) {
        this.launch = -1;
        this.dropHeight = this.y;
        this.drop = c.drop;
        this.air = -1;
      } else if (this.drop === 0) this.slide = c.slide;
    }
    return true;
  }
  advance(seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0 || !(c.step > 0)) return;
    // Bounded even for a corrupt clock. Real frames enter with <= 1/30 s.
    const steps = Math.min(Math.ceil(seconds / c.step), 120 * 120);
    for (let i = 0; i < steps && seconds > 1e-9 && !this.hit; i++) {
      const dt = Math.min(c.step, seconds);
      this.tick(dt);
      seconds -= dt;
    }
  }
  tick(dt: number) {
    for (let i = 0; i < this.queue.length;) {
      const q = this.queue[i];
      if (this.act(q.action) || (q.left -= dt) <= 0) this.removeInput(i);
      else i++;
    }
    this.magnet = Math.max(0, this.magnet - dt);
    this.faith = this.faith <= dt + 1e-9 ? 0 : this.faith - dt;
    this.blessing = Math.max(0, this.blessing - dt);
    this.shield = Math.max(0, this.shield - dt);
    this.speed = Math.min(c.maxSpeed, this.speed + c.acceleration * dt);
    const metres = Math.floor(this.distance);
    const double = this.events.active === "Gideon",
      startScore = double ? this.score : 0;
    this.distance += this.velocity * dt;
    this.events.tick(this, dt);
    // Accrue only new points at the current multiplier. Missing a coin never erases score.
    this.bonus += (Math.floor(this.distance) - metres) * (this.multiplier - 1);
    this.laneAge += dt;
    this.move = Math.max(0, this.move - dt);
    if (this.move < 1e-9) this.move = 0;
    const target = this.lane * c.lane;
    if (this.move > 0)
      this.x += (target - this.x) * (1 - Math.exp(-c.laneDamping * dt));
    else this.x = target;
    this.slide = Math.max(0, this.slide - dt);
    const airborne = this.y > 0;
    if (this.drop > 0) {
      this.drop = Math.max(0, this.drop - dt);
      if (this.drop < 1e-9) {
        this.drop = 0;
        this.slide = c.slide;
      }
      this.y = (this.dropHeight * this.drop) / c.drop;
    } else if (this.launch >= 0) {
      const traveled = this.distance - this.launch;
      this.y = rampLift(traveled);
      this.air = ((c.rise + c.fall) * traveled) / c.flight;
      if (traveled >= c.flight) {
        this.air = this.launch = -1;
        this.y = 0;
      }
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
    if (airborne && this.y === 0) {
      this.landings++;
      if (!this.slide) {
        for (let jump = 0; jump < this.queue.length; jump++)
          if (this.queue[jump].action === "jump") {
            this.removeInput(jump);
            this.act("jump");
            break;
          }
      }
    }
    for (let i = 0; i < this.rows.length; i++) {
      const row = this.rows[i],
        d = row.z - this.distance;
      if (d < -c.recycleBehind) {
        // At most one relocation per slot, including a restored distant run.
        this.farthest =
          Math.max(this.distance, this.farthest) + spacing(this.next);
        recycle(row, this.next++, this.farthest);
        if (!this.trial.reserve(row)) this.events.decorate(row);
        continue;
      }
      const lateral = Math.abs(this.x - (row.trail - 1) * c.lane);
      this.events.interact(this, row, d, lateral);
      if (
        row.ramp &&
        d <= 0 &&
        d + this.velocity * dt > 0 &&
        lateral < c.pickup &&
        this.y === 0
      ) {
        this.launch = row.z;
        this.air = 0;
        this.slide = 0;
        this.jumps++;
      }
      if (row.dodged && d < -c.hitDepth) {
        row.dodged = false;
        this.bonus += c.closePoints;
        this.closeCalls++;
      }
      if (
        row.power &&
        (row.power !== "faith" ||
          this.y >= c.clearance ||
          !row.blocks[row.trail]) &&
        Math.abs(d) < c.powerReach &&
        lateral < c.powerReach
      ) {
        if (row.power === "magnet") this.magnet = c.magnetSeconds;
        else if (row.power === "faith")
          this.shields = Math.min(c.shieldLimit, this.shields + 1);
        else this.blessing = c.blessingSeconds;
        this.activations++;
        row.power = null;
      }
      if (row.gold) {
        for (let j = 0; j < 9; j++) {
          const bit = 1 << j;
          if (!(row.gold & bit)) continue;
          const gap = d - 3 * Math.floor(j / 3);
          if (gap >= c.pickup) continue;
          if (gap <= -c.pickup) {
            row.gold &= ~bit;
            continue;
          }
          if (
            !this.magnet &&
            Math.abs(this.x - ((j % 3) - 1) * c.lane) >= c.pickup
          )
            continue;
          row.gold &= ~bit;
          this.pickupY = this.y + c.coinHeight;
          this.collectCoin(1);
        }
      }
      if (d <= coinLead(row, 0) + this.magnetRange) {
        for (let j = 0; j < coinsPerRow; j++) {
          const bit = 1 << j;
          if ((row.coins | row.missed) & bit) continue;
          const lead = coinLead(row, j),
            gap = d - lead;
          if (gap > this.magnetRange) break;
          if (gap <= -c.pickup) {
            row.missed |= bit;
            this.streak = 0;
            continue;
          }
          // Once pulled into flight, a coin finishes travelling even if the timer ends.
          if (this.magnet > 0 || this.events.magnetic) row.pulling |= bit;
          if (gap >= c.pickup) continue;
          const lift = coinLift(row, lead);
          if (
            !(row.pulling & bit) &&
            (lateral >= c.pickup ||
              (lift > 0 && Math.abs(this.y - lift) > c.arcTolerance))
          )
            continue;
          row.coins |= bit;
          this.pickupY =
            (row.pulling & bit ? Math.max(this.y, this.events.lift) : lift) +
            c.coinHeight;
          this.collectCoin(row.ramp ? 2 : 1);
        }
      }
      if (this.shield > 0 || Math.abs(d) > c.hitDepth) continue;
      for (let l = 0; l < row.blocks.length; l++) {
        const k = row.blocks[l];
        if (!k || row.bypassed & (1 << l)) continue;
        const center = row.rolling === l ? barrelX(row, d) : (l - 1) * c.lane;
        if (
          k === "pillar" ||
          (k === "cart" || k === "barrel"
            ? this.y < c.clearance
            : this.slide <= 0 || this.y > 0.1)
        ) {
          if (Math.abs(this.x - center) > c.hitWidth) {
            if (
              d > c.hitDepth - this.velocity * dt - 1e-8 &&
              this.laneAge - (c.hitDepth - d) / this.velocity <=
                c.closeWindow + 1e-8 &&
              Math.abs(this.from - center) <= c.hitWidth
            )
              row.dodged = true;
            continue;
          }
          row.dodged = false;
          if (this.faith > 0) {
            this.smash();
            row.blocks[l] = null;
          } else this.hit = k;
        }
      }
    }
    this.trial.tick(this, dt);
    if (double) this.bonus += this.score - startScore;
    if (this.hit) this.events.cancelSurge(this.rows);
  }
}
