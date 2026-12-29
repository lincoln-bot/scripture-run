import test from "node:test";
import assert from "node:assert/strict";
import { Run, generate, barrelX, coinsPerRow, spacing } from "../src/game.ts";
import { Session } from "../src/session.ts";
import { config as c } from "../src/config.ts";
function setup(n, z) {
  const r = new Run();
  r.rows = [generate(n, z)];
  return r;
}
test("A close call requires a timely lane change away from a real threat and awards once", () => {
  for (const time of [0.08, 0.149, 0.151, 0.16, 0.3]) {
    const r = setup(0, c.hitDepth + time * c.maxSpeed);
    r.speed = c.maxSpeed;
    r.rows[0].coins = 511;
    r.input("left");
    r.advance(0.44);
    assert.equal(r.hit, null);
    assert.equal(r.closeCalls, Number(time <= c.closeWindow));
    assert.equal(r.score, Math.floor(r.distance) + r.closeCalls * 50);
  }
  for (const mode of ["shield", "jump", "hit", "empty"]) {
    const r = setup(0, 1.78);
    if (mode === "shield") r.shield = 1;
    if (mode === "jump") r.input("jump");
    if (mode === "empty") r.rows[0].blocks.fill(null);
    if (mode !== "hit") r.input("left");
    r.advance(0.32);
    assert.equal(r.closeCalls, 0);
  }
});
test("Moving barrel crosses a lane, then stays in its collision lane and a shield removes it", () => {
  const r = setup(6, 5),
    row = r.rows[0];
  const target = (row.rolling - 1) * c.lane;
  assert.equal(Math.abs(barrelX(row, 18) - target), c.lane);
  assert.equal(barrelX(row, c.hitDepth), target);
  r.x = r.from = target;
  r.lane = row.rolling - 1;
  r.advance(0.5);
  assert.equal(r.hit, "barrel");
  r.hit = null;
  r.faith = 1;
  r.advance(0.1);
  assert.equal(r.shatters, 1);
  assert.equal(row.blocks[row.rolling], null);
});
test("Launch follows the bonus arc at both speeds, lands before next row and supports fast drop", () => {
  for (const speed of [c.startSpeed, c.maxSpeed]) {
    const r = setup(9, 2);
    r.speed = speed;
    r.rows[0].trail = 1;
    assert.ok(r.rows[0].ramp);
    r.advance(8 / speed);
    assert.ok(r.y > 3.3);
    r.advance(6.1 / speed);
    assert.equal(r.y, 0);
    assert.equal(r.jumps, 1);
    assert.equal(r.coins, 2 * coinsPerRow);
    assert.ok(spacing(10) >= c.flight + c.rowSpacing);
  }
  const r = setup(9, 2);
  r.rows[0].trail = 1;
  r.advance(0.4);
  r.input("slide");
  r.advance(0.1);
  assert.equal(r.launch, -1);
  assert.ok(r.slide > 0);
});
test("First run hints persist once, resume freezes time without granting a revive", () => {
  const data = new Map(),
    store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
  const g = new Session(store);
  g.start();
  assert.ok(g.tutorial);
  g.pause(true);
  g.pause(false);
  g.advance(2);
  assert.equal(g.resumeLeft, 1);
  g.input("left");
  g.advance(1);
  assert.equal(g.run.distance, 0);
  assert.equal(g.run.shield, 0);
  g.advance(0.1);
  assert.ok(g.run.distance > 0);
  assert.equal(g.run.x, 0);
  g.crash();
  g.advance(0.8);
  g.pause(true);
  g.pause(false);
  g.answer(g.question.correctIndex);
  g.advance(2);
  assert.equal(g.selected, null);
  assert.equal(g.remaining, 10);
  const next = new Session(store);
  next.start();
  assert.ok(!next.tutorial);
});
