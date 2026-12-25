import test from "node:test";
import assert from "node:assert/strict";
import { Run, generate, kinds } from "../src/game.ts";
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
  r.advance(0.08);
  assert.equal(r.x, c.lane);
  r.advance(0.12);
  assert.ok(Math.abs(r.x) < 0.001);
});
test("apex, landing, buffered jump, quick drop", () => {
  const r = new Run();
  r.input("jump");
  r.advance(0.28);
  assert.equal(r.y, 1.8);
  r.advance(0.15);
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
