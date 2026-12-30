import test from "node:test";
import assert from "node:assert/strict";
import { Run } from "../src/game.ts";
import { Session } from "../src/session.ts";
import { config as c } from "../src/config.ts";
import { INCOMING_TRIAL } from "../src/trial.ts";
import { OneShots } from "../src/utils/oneShots.ts";

function stage(r = new Run()) {
  for (const row of r.rows) {
    row.blocks.fill(null);
    row.coins = 511;
    row.power = null;
  }
  r.trial.next = 0.01;
  r.advance(c.step);
  assert.ok(r.trial.active);
  assert.equal(r.trial.remaining, c.trialWarning);
  assert.ok(-r.trial.z > r.velocity * c.trialWarning);
  return r;
}
test("Incoming trial rushes in, respects its 1.2s telegraph and awards a clean jump once", () => {
  for (const speed of [c.startSpeed, c.maxSpeed]) {
    const r = new Run();
    r.speed = speed;
    stage(r);
    r.advance(c.trialWarning - c.rise);
    assert.equal(r.hit, null);
    r.input("jump");
    r.advance(c.rise + 0.04);
    assert.equal(r.hit, null);
    assert.equal(r.trial.cleared, 1);
    assert.equal(r.bonus, 75);
    assert.ok(r.trial.reward > 0);
    r.advance(2);
    assert.equal(r.trial.cleared, 1);
    assert.equal(r.trial.reward, 0);
  }
});
test("Sliding fails. Moving away, a shield or protected flight never earns a jump reward", () => {
  for (const action of ["stand", "slide", "left", "shield", "flight"]) {
    const r = stage(new Run(action === "flight" ? "Elijah" : "David"));
    r.advance(0.9);
    assert.equal(r.hit, null);
    if (action === "shield") r.faith = 1;
    else if (action === "flight") {
      r.events.charge = 25;
      r.events.activate();
    } else if (action !== "stand") r.input(action);
    r.advance(0.28);
    assert.equal(r.hit, null);
    r.advance(0.05);
    assert.equal(
      r.hit,
      action === "slide" || action === "stand" ? INCOMING_TRIAL : null,
    );
    assert.equal(r.trial.cleared, 0);
    assert.equal(r.shatters, action === "shield" ? 1 : 0);
  }
});
test("Pause freezes the warning and a correct revive clears the trial", () => {
  const s = new Session({ getItem: () => null, setItem() {} });
  s.start();
  stage(s.run);
  s.pause(true);
  s.advance(2);
  s.pause(false);
  s.advance(c.resumeSeconds);
  assert.equal(s.run.trial.remaining, 1.2);
  s.advance(1.3);
  assert.equal(s.phase, "stumbling");
  s.advance(c.stumble);
  s.answer(s.question.correctIndex);
  s.advance(c.feedback);
  s.advance(c.countdown);
  s.advance(0.3);
  assert.ok(s.active);
  assert.equal(s.run.hit, null);
  assert.equal(s.run.trial.active, false);
});
test("An unexpected overhead obstacle suppresses the whole trial", () => {
  const r = new Run();
  r.trial.next = 0.01;
  r.rows[0].blocks[1] = "arch";
  r.advance(0.2);
  assert.equal(r.trial.active, false);
  assert.ok(r.trial.next > 200);
});
test("100 km simulation bounds all active gaps, keeps the pool and provides clear approaches at speed", () => {
  const r = new Run("Elijah");
  r.shield = 10000;
  r.speed = c.maxSpeed;
  const pool = r.rows.slice(),
    trial = r.trial;
  let seen = 0,
    wasActive = false;
  for (let i = 0; i < 51000 && r.distance < 100000; i++) {
    if (i % 155 === 0) {
      r.events.charge = 25;
      r.events.activate();
    }
    const before = r.distance;
    r.advance(0.1);
    assert.ok(r.distance > before && r.velocity <= c.speedLimit);
    assert.equal(r.trial, trial);
    assert.equal(r.rows.length, pool.length);
    for (let j = 0; j < pool.length; j++) {
      assert.equal(r.rows[j], pool[j]);
      const gap = r.rows[j].z - r.distance;
      assert.ok(gap >= -20 && gap <= 150);
      if (trial.active && gap >= 0 && gap < -trial.z + 0.8) {
        assert.equal(r.rows[j].ramp, false);
        assert.ok(r.rows[j].blocks.every((k) => !k));
      }
    }
    if (trial.active) {
      assert.equal(r.events.surge, 0);
      if (!wasActive) seen++;
    }
    wasActive = trial.active;
  }
  assert.ok(r.distance >= 100000);
  assert.ok(seen > 200);
  assert.equal(r.hit, null);
});
test("Invalid deltas and distant restores never trigger unbounded recycling", () => {
  const r = new Run();
  for (const dt of [NaN, -1, Infinity]) r.advance(dt);
  assert.equal(r.distance, 0);
  r.distance = 10_000_000;
  r.advance(0.02);
  assert.ok(
    r.rows.every((row) => row.z > r.distance && row.z < r.distance + 150),
  );
});
test("Audio bursts have a hard ceiling and release only their private nodes, including after errors", () => {
  const shots = new OneShots();
  let dropped = 0;
  const bus = {
    disconnect() {
      assert.fail("disconnected the mix bus");
    },
  };
  const stage = {
    connect() {},
    disconnect() {
      dropped++;
    },
  };
  const source = () => ({
    context: { state: "running" },
    connect() {},
    disconnect() {
      dropped++;
    },
    start() {},
    stop() {},
  });
  const playing = Array.from({ length: shots.limit }, source);
  for (let i = 0; i < 100; i++) {
    for (const node of playing) assert.ok(shots.play(node, bus, stage));
    assert.equal(shots.play(source(), bus), false);
    for (const node of playing) {
      node.onended();
      assert.equal(node.onended, null);
    }
    assert.equal(shots.count, 0);
  }
  assert.equal(dropped, shots.limit * 200);
  assert.equal(
    shots.play(
      {
        ...source(),
        start() {
          throw Error();
        },
      },
      bus,
      stage,
    ),
    false,
  );
  assert.equal(shots.count, 0);
});
