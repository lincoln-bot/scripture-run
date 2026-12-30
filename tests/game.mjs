import test from "node:test";
import assert from "node:assert/strict";
import {
  Run,
  generate,
  kinds,
  coinLead,
  coinLift,
  coinsPerRow,
  spacing,
} from "../src/game.ts";
import { config as c } from "../src/config.ts";
test("every row has a reachable open lane, even at maximum speed", () => {
  assert.ok((c.rowSpacing - 2 * c.hitDepth) / c.maxSpeed > 2 * c.laneSeconds);
  for (let i = 0; i < 5000; i++) assert.ok(generate(i).blocks.includes(null));
});
test("lane timing and buffer", () => {
  const r = new Run();
  r.input("right");
  r.advance(0.04);
  r.input("left");
  r.advance(c.laneSeconds - 0.04);
  assert.equal(r.x, c.lane);
  r.advance(c.laneSeconds);
  assert.ok(Math.abs(r.x) < 0.001);
});
test("apex, landing, buffered jump, quick drop", () => {
  const r = new Run();
  r.input("jump");
  r.advance(c.rise);
  assert.equal(r.y, c.height);
  r.advance(c.fall - 0.07);
  r.input("jump");
  r.advance(0.07);
  assert.equal(r.y, 0);
  r.advance(0.15);
  assert.ok(r.y > 1);
  r.input("slide");
  r.advance(0.1);
  assert.equal(r.y, 0);
  assert.ok(r.slide > 0);
});
for (const k of kinds)
  test(k + " collision and avoidance", () => {
    for (const action of [null, "left", "jump", "slide"]) {
      const r = new Run();
      r.rows[0].blocks = [null, k, null];
      r.distance = c.firstRow - 2.3;
      if (action) r.input(action);
      r.advance(0.42);
      const safe =
        action === "left" ||
        (action === "jump" && ["cart", "barrel"].includes(k)) ||
        (action === "slide" && ["arch", "banner"].includes(k));
      assert.equal(r.hit, safe ? null : k);
    }
  });
test("jump arcs track the actual jump at both speed limits", () => {
  for (const speed of [c.startSpeed, c.maxSpeed]) {
    const r = new Run();
    r.speed = speed;
    if (speed === c.maxSpeed) {
      r.distance = 1100;
      r.rows.forEach((row) => (row.z += 1100));
    }
    const row = r.rows[0];
    assert.equal(coinLift(row, 0), c.height);
    assert.ok(coinLead(row, coinsPerRow - 1) < 0);
    r.advance(c.firstRow / speed - c.rise);
    r.input("jump");
    r.advance(c.rise + c.fall + 0.2);
    assert.equal(r.hit, null);
    assert.equal(r.landings, 1);
    assert.equal(row.coins, (1 << coinsPerRow) - 1);
  }
  const novice = new Run();
  novice.advance(3);
  assert.equal(novice.hit, "barrel");
  assert.equal(novice.rows[0].coins & (1 << 6), 0);
});
test("busy sections have breaks and a continuous route at the cap", () => {
  const r = new Run();
  r.speed = c.maxSpeed;
  let last = 0,
    empty = 0;
  for (let n = 0; n < 300; n++) {
    const row = r.rows.reduce((a, b) =>
      (a.z < b.z && a.z > last) || b.z <= last ? a : b,
    );
    assert.ok(row.z > last);
    assert.ok(row.z - last > c.maxSpeed * 2 * c.laneSeconds + 2 * c.hitDepth);
    if (row.blocks.every((k) => !k)) empty++;
    const open = row.blocks.indexOf(null) - 1;
    assert.ok(open >= -1);
    const delta = open - r.lane;
    for (let i = 0; i < Math.abs(delta); i++)
      r.input(delta > 0 ? "right" : "left");
    const end = row.z + c.hitDepth + 0.05;
    // Follow the same walkable route, jumping only for a telegraphed trial.
    while (r.distance < end - 1e-7 && !r.hit) {
      if (r.trial.active && r.trial.remaining <= c.rise && r.air < 0)
        r.input("jump");
      r.advance(Math.min(1 / 60, (end - r.distance) / c.maxSpeed));
    }
    assert.equal(r.hit, null);
    assert.equal(r.lane, open);
    last = row.z;
  }
  assert.ok(empty >= Math.floor(295 / (c.busyRows + c.restRows)));
  assert.equal(spacing(1), c.rowSpacing);
});
test("faster launch, smooth acceleration and hard speed cap", () => {
  const r = new Run();
  r.rows = [];
  r.advance(1);
  assert.ok(Math.abs(r.speed - c.startSpeed - c.acceleration) < 1e-7);
  r.advance(60);
  assert.equal(r.speed, c.maxSpeed);
});

test("jump is consumed on the landing step, or expires outside the buffer", () => {
  assert.equal(c.buffer, 0.15);
  for (const lead of [0.1, 0.14, 0.17]) {
    const r = new Run();
    r.input("jump");
    r.advance(c.rise + c.fall - lead);
    r.input("jump");
    r.advance(lead);
    assert.equal(r.air, lead <= c.buffer ? 0 : -1);
    assert.equal(r.queue.length, 0);
  }
});
test("a drop supersedes a buffered jump and grants a full slide on touchdown", () => {
  const r = new Run();
  r.input("jump");
  r.advance(c.rise);
  r.input("jump");
  r.advance(0.02);
  r.input("slide");
  r.advance(c.drop / 2);
  assert.ok(r.y > 0 && r.drop > 0);
  assert.equal(r.slide, 0);
  r.advance(c.drop / 2);
  assert.equal(r.y, 0);
  assert.equal(r.slide, c.slide);
  assert.equal(r.queue.length, 0);
});
test("row pool reuses block arrays and resets coins when recycled", () => {
  const r = new Run();
  const pool = r.rows.map((row) => row.blocks);
  r.rows[0].coins = 511;
  r.shield = 20;
  r.advance(3);
  assert.equal(r.rows[0].z, c.firstRow);
  r.advance(1);
  assert.ok(r.rows[0].z > 100);
  assert.equal(r.rows[0].coins, 0);
  r.rows.forEach((row, i) => assert.equal(row.blocks, pool[i]));
});
