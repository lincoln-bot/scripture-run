import assert from "node:assert/strict";
import test from "node:test";
import { Run } from "../src/game.ts";
import { Session } from "../src/session.ts";
import { config as c } from "../src/config.ts";

function approach(exit, lead = 0.6) {
  const r = new Run();
  r.turns.exit = exit;
  r.rows = [];
  r.speed = c.maxSpeed;
  r.distance = r.turns.at - r.speed * lead;
  return r;
}
test("outside window changes lanes, early input selects a turn without lane movement", () => {
  const early = c.turnWindow + c.turnBuffer;
  const r = approach(1, early + 0.2);
  r.input("right");
  r.advance(0.21);
  assert.equal(r.lane, 1);
  assert.equal(r.turns.choice, 0);
  r.input("right");
  r.advance(0.02);
  assert.equal(r.turns.choice, 1);
  r.advance(early + 0.2);
  assert.equal(r.hit, null);
});
for (const side of [-1, 1]) {
  const action = side === 1 ? "right" : "left";
  test(
    action + " turn at a T, plus last-tick correction at a one-way corner",
    () => {
      for (const exit of [side, 0]) {
        const r = approach(exit);
        if (exit !== 0) r.input(side === 1 ? "left" : "right");
        r.advance(0.597);
        r.input(action);
        r.input("jump");
        r.advance(0.13);
        assert.equal(r.hit, null);
        assert.equal(r.turns.choice, side);
        assert.ok(r.y > 0);
        assert.equal(r.lane, 0);
        r.input("slide");
        r.advance(0.14);
        assert.ok(r.slide > 0);
        r.advance(1);
        assert.equal(r.turns.choice, 0);
        assert.ok(r.turns.at > r.distance);
        r.input(action);
        r.advance(0.13);
        assert.equal(r.lane, side);
      }
    },
  );
}
test("wrong way or no input causes one impact, quiz, automatic turn, countdown and shield", () => {
  for (const exit of [-1, 0, 1]) {
    const events = [];
    const g = new Session({ getItem: () => null, setItem: () => {} }, (e) =>
      events.push(e),
    );
    g.start();
    g.run = approach(exit);
    if (exit) g.input(exit === 1 ? "left" : "right");
    g.advance(0.65);
    assert.equal(g.phase, "stumbling");
    assert.equal(g.run.hit, "turn");
    g.crash();
    assert.deepEqual(events, ["trip"]);
    const distance = g.run.distance;
    g.advance(c.stumble);
    assert.equal(g.phase, "quiz");
    g.answer(g.question.correctIndex);
    g.advance(c.feedback + 0.05);
    assert.ok(g.correcting);
    const mid = g.run.turns.recovery;
    assert.ok(mid > 0 && mid < g.run.turns.radius * 2);
    g.pause(true);
    g.advance(5);
    assert.equal(g.run.turns.recovery, mid);
    g.pause(false);
    g.advance(c.turnCamera - 0.05);
    assert.equal(g.phase, "countdown");
    assert.equal(g.run.turns.choice, exit || 1);
    assert.ok(g.run.turns.pivot < distance);
    g.advance(c.countdown);
    assert.equal(g.run.distance, distance);
    assert.equal(g.run.shield, 2);
    g.advance(1);
    assert.equal(g.phase, "running");
    assert.equal(g.run.hit, null);
  }
});
test("missed junction with exhausted revives goes directly to capture", () => {
  const g = new Session({ getItem: () => null, setItem: () => {} });
  g.start();
  g.run = approach(1);
  g.revives = c.maxRevives;
  g.advance(0.7);
  assert.equal(g.phase, "caught");
});
test("a long course keeps clear margins, reachable turns and a bounded row pool", () => {
  const r = new Run();
  let passed = 0;
  for (let i = 0; i < 18000; i++) {
    const a = r.turns.at;
    if (a > r.distance && a - r.distance < r.speed * c.turnReaction)
      r.input(r.turns.exit === -1 ? "left" : "right");
    for (const row of r.rows) {
      if (Math.abs(row.z - a) < c.turnClear)
        assert.ok(!row.blocks.some(Boolean));
      row.blocks.fill(null);
    }
    r.advance(0.1);
    assert.equal(r.hit, null);
    assert.equal(r.rows.length, 6);
    if (a !== r.turns.at) {
      passed++;
      if (r.speed === c.maxSpeed) {
        const t = (r.turns.at - a) / c.maxSpeed;
        assert.ok(t >= c.turnMin && t <= c.turnMax);
      }
    }
  }
  assert.ok(passed > 100);
});

test("coins can be collected across a curved junction without duplicate pickups", () => {
  const r = approach(0, 0.85);
  const z = r.turns.at + 6;
  r.rows = [r.row(22, z)];
  r.input("right");
  r.advance(1.4);
  assert.equal(r.coins, 9);
  assert.equal(r.hit, null);
  r.advance(0.15);
  assert.equal(r.coins, 9);
});
test("timeout on a missed turn still catches the runner and saves just once", () => {
  let writes = 0;
  const g = new Session({
    getItem: () => null,
    setItem: (k) => {
      if (k === "covenant.totals") writes++;
    },
  });
  g.start();
  g.run = approach(0);
  g.advance(0.65);
  g.advance(c.stumble);
  g.advance(c.quiz);
  g.advance(c.feedback);
  assert.equal(g.phase, "caught");
  g.advance(c.caught);
  g.advance(10);
  assert.equal(g.phase, "gameOver");
  assert.equal(writes, 1);
});

for (const speed of [c.startSpeed, c.maxSpeed])
  for (const exit of [-1, 1, 0])
    for (const side of exit ? [exit] : [-1, 1]) {
      test(
        "instant plant, separate heading and follow clocks " +
          [speed, exit, side].join("/"),
        () => {
          const r = approach(exit);
          r.speed = speed;
          r.distance = r.turns.at - 0.25 * speed;
          const d = r.distance;
          r.input(side === 1 ? "right" : "left");
          assert.equal(r.turns.plant, d);
          r.advance(1 / 60);
          assert.ok(
            side * r.turns.runnerYaw > side * r.turns.cameraYaw &&
              side * r.turns.cameraYaw > 0,
          );
          r.advance(c.turnSeconds - 1 / 60);
          assert.ok(Math.abs(r.turns.runnerYaw - (side * Math.PI) / 2) < 1e-6);
          assert.ok(Math.abs(r.turns.cameraYaw) < Math.PI / 2);
          r.advance(c.turnCamera - c.turnSeconds);
          assert.ok(Math.abs(r.turns.cameraYaw - (side * Math.PI) / 2) < 1e-6);
          assert.ok(r.distance - d >= speed * c.turnCamera - 0.0001);
          assert.equal(r.lane, 0);
          assert.equal(r.x, 0);
          assert.equal(r.turns.serial, 1);
        },
      );
    }
test("buffer fires automatically at the first allowed simulation step", () => {
  const r = approach(-1, c.turnWindow + 0.1);
  r.input("left");
  r.advance(0.09);
  assert.equal(r.turns.plant, null);
  r.advance(0.02);
  assert.equal(r.turns.serial, 1);
  assert.equal(r.x, 0);
  assert.ok(c.turnReaction >= 0.8);
});
