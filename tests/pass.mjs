import test from "node:test";
import assert from "node:assert/strict";
import { passProgress } from "../src/pass.ts";
import { config as c } from "../src/config.ts";
for (const speed of [c.startSpeed, c.maxSpeed]) {
  test("obstacles and coins clear the foreground at speed " + speed, () => {
    for (const edge of [c.hitDepth, c.pickup]) {
      const progress = (t) => passProgress(edge + t * speed, speed, edge);
      assert.equal(progress(-1), 0);
      assert.equal(progress(0), 0);
      assert.ok(Math.abs(progress(c.retractSeconds / 2) - 0.875) < 1e-6);
      assert.equal(progress(c.retractSeconds + 0.001), 1);
      assert.equal(progress(1), 1);
    }
  });
}
