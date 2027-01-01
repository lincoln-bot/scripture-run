import test from "node:test";
import assert from "node:assert/strict";
import { Run, generate, coinsPerRow, coinLead, powers } from "../src/game.ts";
import { Session } from "../src/session.ts";
import { config as c } from "../src/config.ts";

function clean(run = new Run()) {
  for (const row of run.rows) {
    row.power = null;
    row.blocks.fill(null);
    row.arc = false;
    row.trail = 1;
  }
  return run;
}
function meet(run, power) {
  const row = run.rows[0];
  row.z = run.distance + 0.75;
  row.power = power;
  row.coins = (1 << coinsPerRow) - 1;
  run.advance(c.step);
  assert.equal(row.power, null);
  assert.equal(run.activations, 1);
}
test("a perfect line boosts new points, a miss resets once and never claws back points", () => {
  const r = clean();
  r.speed = c.maxSpeed;
  for (let i = 0; i < 3; i++) {
    r.advance((r.rows[i].z - r.distance) / r.speed);
    assert.equal(r.streak, (i + 1) * 9);
    assert.equal(r.multiplier, Math.min(3, i + 2));
  }
  const earned = r.score;
  assert.ok(earned > r.distance + 10 * r.coins);
  r.input("right");
  r.advance(0.23);
  assert.equal(r.streak, 0);
  assert.equal(r.multiplier, 1);
  assert.ok(r.score >= earned);
  r.input("left");
  r.advance(0.25);
  assert.ok(r.streak > 0);
  const score = r.score;
  r.advance(0.01);
  assert.ok(r.score >= score);
});
test("magnet catches high and far lane coins and expires after 8s", () => {
  const r = clean();
  meet(r, "magnet");
  assert.equal(r.magnet, 8);
  r.rows[1].arc = true;
  r.rows[1].trail = 0;
  r.rows[1].blocks[0] = "cart";
  r.input("right");
  r.advance(4);
  assert.equal(r.rows[1].coins, 511);
  assert.equal(r.hit, null);
  r.rows = [];
  r.advance(3.99);
  assert.ok(r.magnet > 0);
  r.advance(0.02);
  assert.equal(r.magnet, 0);
});
test("an attracted coin finishes travelling when the magnet expires", () => {
  const r = clean(),
    row = r.rows[0];
  row.trail = 0;
  r.distance = row.z - coinLead(row, 0) - 2;
  r.magnet = 0.01;
  r.advance(0.2);
  assert.equal(r.magnet, 0);
  assert.ok(row.coins & 1);
});
test("Shield of Faith stores a pickup and smashes repeatedly without tripping or spending a revive", () => {
  const g = new Session({ getItem: () => null, setItem: () => {} });
  g.start();
  const r = clean(g.run);
  meet(r, "faith");
  assert.equal(r.faith, 0);
  assert.equal(r.shields, 2);
  assert.ok(g.activateShield());
  assert.ok(!g.activateShield());
  assert.equal(r.shields, 1);
  r.rows[0].blocks[1] = "barrel";
  r.rows[1].blocks[1] = "pillar";
  g.advance(0.18);
  assert.equal(g.phase, "running");
  assert.equal(g.revives, 0);
  assert.equal(r.shatters, 1);
  assert.ok(r.faith > 5);
  assert.equal(r.rows[0].blocks[1], null);
  g.advance(4);
  assert.equal(g.phase, "running");
  assert.equal(r.shatters, 2);
  assert.ok(r.bonus >= 200);
});
test("revive protection takes priority over the stored shield", () => {
  const r = clean();
  meet(r, "faith");
  r.shield = 2;
  r.rows[0].blocks[1] = "pillar";
  r.advance(0.3);
  assert.equal(r.hit, null);
  assert.equal(r.shatters, 0);
  assert.equal(r.shields, 2);
  assert.equal(r.faith, 0);
  r.rows = [];
  r.advance(9.71);
  assert.equal(r.faith, 0);
});
test("blessing doubles the wallet, not the streak count; paused timers and quiz stay frozen", () => {
  const g = new Session({ getItem: () => null, setItem: () => {} });
  g.start();
  const r = clean(g.run);
  meet(r, "blessing");
  assert.equal(r.blessing, 10);
  g.pause(true);
  g.advance(2);
  assert.equal(r.blessing, 10);
  g.pause(false);
  g.advance(c.resumeSeconds);
  g.advance(3.3);
  assert.equal(r.coins, 18);
  assert.equal(r.streak, 9);
  const remaining = r.blessing;
  g.crash();
  g.advance(0.81);
  g.advance(1);
  assert.equal(g.phase, "quiz");
  assert.equal(r.blessing, remaining);
  g.answer(-1);
  g.advance(2);
  g.advance(2);
  assert.equal(g.bank, 18);
  g.start();
  assert.equal(g.run.blessing, 0);
  assert.equal(g.run.streak, 0);
  assert.equal(g.score, 0);
});
test("power rows cycle on open or jump lanes, recycle correctly and never duplicate a visible type", (t) => {
  // Random trial reservations can replace every occurrence of one power
  // in this short sample. Keep trials enabled on a repeatable course.
  t.mock.method(Math, "random", () => 0.5);
  const r = clean();
  r.shield = 500;
  const seen = new Set();
  for (let i = 0; i < 150; i++) {
    const visible = new Set();
    for (const row of r.rows) {
      if (!row.power) continue;
      assert.equal(
        row.blocks[row.trail],
        row.power === "faith" ? "cart" : null,
      );
      assert.ok(!visible.has(row.power));
      visible.add(row.power);
      seen.add(row.power);
    }
    r.advance(0.35);
  }
  assert.deepEqual(seen, new Set(powers));
  assert.equal(generate(2).power, "magnet");
});
