import test from "node:test";
import assert from "node:assert/strict";
import {
  isAndroidPhone,
  phoneParticles,
  motionBudget,
  maxDelta,
} from "../src/performance.ts";
import { Run } from "../src/game.ts";
import { config as c } from "../src/config.ts";

test("Only Android Mobile UAs enter the phone tier", () => {
  assert.ok(isAndroidPhone("Android 12; wv Chrome Mobile"));
  for (const ua of [
    "Android Tablet",
    "iPhone Mobile Safari",
    "X11 Linux x86_64",
  ])
    assert.equal(isAndroidPhone(ua), false);
  assert.ok(Object.values(phoneParticles).reduce((a, b) => a + b, 0) <= 25);
});
test("30 and 60 Hz match throughout jumps, lane switches, drops and acceleration", () => {
  const a = new Run(),
    b = new Run();
  a.rows = [];
  b.rows = [];
  const input = new Map([
    [0, "right"],
    [1, "jump"],
    [4, "left"],
    [5, "slide"],
    [19, "jump"],
    [24, "left"],
  ]);
  for (let i = 0; i < 900; i++) {
    if (input.has(i)) {
      a.input(input.get(i));
      b.input(input.get(i));
    }
    a.advance(motionBudget(1 / 30));
    b.advance(motionBudget(1 / 60));
    b.advance(motionBudget(1 / 60));
    for (const key of ["x", "y", "distance", "speed", "slide", "air"])
      assert.ok(Math.abs(a[key] - b[key]) < 1e-8, key);
  }
  assert.ok(a.distance > 400);
});
test("Damping snaps exactly by the lane deadline and limits long stalls", () => {
  const r = new Run();
  r.rows = [];
  r.input("left");
  r.advance(c.step);
  assert.ok(
    Math.abs(r.x + c.lane * (1 - Math.exp(-c.laneDamping * c.step))) < 1e-9,
  );
  r.advance(c.laneSeconds - c.step);
  assert.equal(r.x, -c.lane);
  assert.ok(c.step <= maxDelta);
  assert.equal(motionBudget(2), 1 / 30);
});
test("Pooled controls preserve a buffered jump after clearing an interrupted move", () => {
  const r = new Run();
  r.rows = [];
  for (let i = 0; i < 30; i++) {
    r.input("jump");
    r.advance(0.32);
    r.input("jump");
    r.input("right");
    r.advance(0.11);
    assert.ok(r.air >= 0);
    assert.equal(r.queue.length, 0);
    r.input("jump");
    r.input("slide");
    r.queue.length = 0;
    r.advance(0.5);
  }
  assert.equal(r.jumps, 60);
});

test("15, 20 and 24 Hz retain real time, including jumps and lane changes", () => {
  for (const fps of [15, 20, 24, 30, 60]) {
    const r = new Run();
    r.rows = [];
    for (let i = 0; i < fps * 4; i++) {
      if (i === fps) r.input("jump");
      if (i === 2 * fps) r.input("left");
      r.advance(motionBudget(1 / fps));
    }
    assert.ok(
      Math.abs(r.distance - (4 * c.startSpeed + 8 * c.acceleration)) < 0.01,
    );
    assert.equal(r.landings, 1);
    assert.equal(r.x, -c.lane);
  }
});
