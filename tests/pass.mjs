import test from "node:test";
import assert from "node:assert/strict";
import { visibilityAfterPass } from "../src/pass.ts";
import { config as c } from "../src/config.ts";
for (const speed of [c.startSpeed, c.maxSpeed]) {
  test("obstacles and coins clear the foreground at speed " + speed, () => {
    for (const edge of [c.hitDepth, c.pickup]) {
      const opacity = (t) => visibilityAfterPass(edge + t * speed, speed, edge);
      assert.equal(opacity(-1), 1);
      assert.equal(opacity(0), 1);
      assert.ok(Math.abs(opacity(c.passFade / 2) - 0.5) < 1e-6);
      assert.equal(opacity(c.passFade + 0.001), 0);
      assert.equal(opacity(1), 0);
    }
  });
}
