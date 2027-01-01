import test from "node:test";
import assert from "node:assert/strict";
import { Run, generate } from "../src/game.ts";
import { Session } from "../src/session.ts";
import { config as c } from "../src/config.ts";
import { runners, signatures } from "../src/data/characters.ts";

function storage() {
  const m = new Map();
  return { getItem: (k) => m.get(k), setItem: (k, v) => m.set(k, v) };
}
function powered(name) {
  const r = new Run(name);
  r.rows = [];
  r.events.charge = 25;
  assert.ok(r.events.activate());
  return r;
}
function row(z, kind = null) {
  return {
    ...generate(0),
    z,
    blocks: [null, kind, null],
    arc: false,
    coins: 511,
  };
}
test("All sixteen powers require 25 pickups, spend once and expire on simulation time", () => {
  assert.equal(runners.length, 16);
  for (const { name } of runners) {
    assert.ok(signatures[name]);
    const r = new Run(name);
    r.rows = [];
    for (let i = 0; i < 24; i++) r.events.collect();
    assert.equal(r.events.activate(), false);
    r.events.collect();
    assert.ok(r.events.activate());
    assert.equal(r.events.activate(), false);
    r.advance(4.99);
    assert.equal(r.events.active, name);
    r.advance(name === "Deborah" || name === "Nehemiah" ? 1.01 : 0.01);
    assert.equal(r.events.active, null);
    assert.equal(r.events.charge, 0);
  }
});
test("David strikes just his lane and scores once per target", () => {
  const r = powered("David"),
    a = row(9, "arch"),
    b = row(19, "cart");
  a.blocks[2] = "pillar";
  r.rows = [a, b];
  r.advance(0.7);
  assert.equal(r.events.smashed, 2);
  assert.equal(r.bonus, 50);
  assert.equal(a.blocks[2], "pillar");
});
test("Samson and Paul smash on contact, Daniel and Moses clear whole rows", () => {
  for (const name of ["Samson", "Paul", "Daniel", "Moses"]) {
    const r = powered(name),
      a = row(10, "pillar");
    a.blocks[2] = "cart";
    r.rows = [a];
    r.advance(0.91);
    assert.equal(r.hit, null);
    assert.equal(a.blocks[1], null);
    assert.equal(
      a.blocks[2],
      ["Daniel", "Moses"].includes(name) ? null : "cart",
    );
    assert.equal(r.coins, name === "Paul" ? 25 : 0);
  }
});
test("Jericho targets only stone within 60m and Gideon doubles only newly earned points", () => {
  const j = powered("Joshua"),
    a = row(59, "arch"),
    b = row(61, "pillar");
  a.blocks[0] = "barrel";
  a.blocks[2] = "pillar";
  j.rows = [a, b];
  j.advance(0.01);
  assert.deepEqual(a.blocks, ["barrel", null, null]);
  assert.equal(b.blocks[1], "pillar");
  const g = powered("Gideon");
  g.bonus = 17;
  g.rows = [row(4, "pillar")];
  g.advance(0.5);
  assert.equal(g.score, 17 + Math.floor(g.distance) * 2);
  assert.equal(g.events.smashed, 1);
});
test("Prophetic Slow-Mo slows by 30%, Elijah accelerates, water powers attract and clear low obstacles", () => {
  for (const name of ["Deborah", "Peter", "Jonah", "Elijah"]) {
    const r = powered(name);
    r.speed = c.maxSpeed;
    r.rows = [
      { ...row(3, name === "Deborah" ? null : "barrel"), trail: 2, coins: 255 },
    ];
    r.advance(0.2);
    assert.ok(
      Math.abs(
        r.distance -
          0.2 *
            Math.min(
              c.speedLimit,
              c.maxSpeed *
                (name === "Deborah" ? 0.7 : name === "Elijah" ? 1.2 : 1),
            ),
      ) < 1e-5,
    );
    assert.equal(r.coins, name === "Deborah" ? 0 : 1);
  }
  const p = powered("Peter");
  p.rows = [row(5, "barrel"), row(10, "pillar")];
  p.advance(1);
  assert.equal(p.hit, "pillar");
});
test("Esther triples pickups while rain gives 20 shekels independently", () => {
  const r = powered("Esther");
  r.rows = [{ ...row(2), coins: 255 }];
  r.advance(5);
  assert.equal(r.coins, 23);
});
test("Quest gates, Red Sea boundaries, quiz and relic progress survive reload", () => {
  const store = storage();
  let g = new Session(store);
  g.bank = 30000;
  for (const name of ["Peter", "Deborah", "Gideon"])
    assert.equal(g.choose(name), false);
  assert.ok(g.choose("Joshua"));
  assert.equal(g.bank, 0);
  g.start();
  g.run.rows = [];
  g.run.distance = 740;
  g.run.speed = c.maxSpeed;
  g.advance(770 / c.maxSpeed);
  assert.equal(g.progress.sea, 750);
  g = new Session(store);
  g.start();
  g.run.rows = [];
  g.run.distance = 750;
  g.run.speed = c.maxSpeed;
  for (let i = 0; i < 2; i++) {
    g.advance(751 / c.maxSpeed);
    assert.ok(!g.unlocked.has("Peter"));
    g = new Session(store);
    g.start();
    g.run.rows = [];
    g.run.distance = 750;
    g.run.speed = c.maxSpeed;
  }
  g.advance(251 / c.maxSpeed);
  assert.ok(g.unlocked.has("Peter"));
  for (let i = 1; i <= 40; i++) {
    g = new Session(store);
    g.start();
    g.crash();
    g.advance(0.8);
    g.answer(g.question.correctIndex);
    assert.equal(g.unlocked.has("Deborah"), i >= 40);
  }
  for (const relic of [...Array(10).fill("torch"), "scroll"]) {
    g = new Session(store);
    g.start();
    g.run.rows = [{ ...row(0.5), relic }];
    g.advance(0.2);
    assert.equal(g.run.coins, relic === "scroll" ? 100 : 0);
    assert.equal(g.run.events.charge, 0);
  }
  g = new Session(store);
  assert.equal(g.progress.scrolls, 1);
  for (const name of ["Joshua", "Peter", "Deborah", "Gideon"])
    assert.ok(g.choose(name));
});
test("Live pool reserves three dodgeable hazards per kilometre, relics use clear lanes", () => {
  const r = new Run();
  r.shield = 999;
  const seen = new Map(),
    scrolls = new Set(),
    torches = new Set();
  for (let i = 0; i < 1600; i++) {
    r.advance(0.1);
    for (const a of r.rows) {
      if (a.warning >= 0) {
        assert.equal(a.blocks.filter(Boolean).length, 1);
        assert.equal(a.blocks[a.warning], "pillar");
        assert.equal(a.ramp, false);
        assert.equal(a.rolling, -1);
        seen.set(a.z, a.warning);
      }
      if (a.relic) {
        assert.equal(a.blocks[a.trail], null);
        (a.relic === "torch" ? torches : scrolls).add(a.z);
      }
    }
  }
  assert.ok(scrolls.size >= 4 && torches.size >= 3);
  for (let k = 1; k <= 3; k++) {
    const rows = [...seen].filter(([z]) => z >= k * 1000 && z < k * 1000 + 150);
    assert.equal(rows.length, 3);
    assert.notEqual(rows[0][1], rows[1][1]);
    assert.notEqual(rows[1][1], rows[2][1]);
  }
});
test("Surges freeze on pause, pay exactly once after 8s, and a crash forfeits payout through a revive", () => {
  const g = new Session(storage());
  g.start();
  const r = g.run;
  r.rows = [];
  r.distance = 999.99;
  g.advance(c.step);
  assert.equal(r.events.surge, 8);
  g.pause(true);
  g.advance(12);
  g.pause(false);
  g.advance(3);
  g.advance(7.99);
  assert.equal(r.coins, 0);
  g.advance(0.01);
  assert.equal(r.coins, 500);
  g.advance(1);
  assert.equal(r.coins, 500);
  r.distance = 1999.99;
  r.rows = [row(2001, "pillar")];
  g.advance(0.2);
  assert.equal(g.phase, "stumbling");
  assert.equal(r.events.surge, 0);
  g.advance(0.8);
  g.answer(g.question.correctIndex);
  g.advance(1.5);
  g.advance(1.5);
  r.rows = [];
  g.advance(9);
  assert.equal(r.coins, 500);
});
