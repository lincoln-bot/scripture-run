import test from "node:test";
import assert from "node:assert/strict";
import { Run, generate, spacing } from "../src/game.ts";
import { Session, totalsKey } from "../src/session.ts";
import { config as c } from "../src/config.ts";

function store() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key),
    setItem: (key, value) => values.set(key, value),
  };
}
function wave(z, kind = null) {
  return {
    ...generate(0),
    z,
    blocks: [null, kind, null],
    coins: 511,
    arc: false,
  };
}
function powered(hero) {
  const r = new Run(hero);
  r.events.charge = 25;
  r.events.activate();
  return r;
}
test("Inventory persists zero, caps at three and cannot be consumed during pause, revive or dome", () => {
  const db = store(),
    g = new Session(db);
  assert.equal(g.activateShield(), false);
  g.start();
  assert.equal(g.run.shields, 1);
  g.pause(true);
  assert.ok(!g.activateShield());
  g.pause(false);
  g.advance(c.resumeSeconds);
  g.run.shield = 1;
  assert.ok(!g.activateShield());
  g.run.shield = 0;
  assert.ok(g.activateShield());
  assert.ok(!g.activateShield());
  assert.equal(new Session(db).run.shields, 0);
  g.run.rows = [wave(1, "barrel"), wave(9, "arch"), wave(14, "pillar")];
  g.advance(1.4);
  assert.equal(g.run.bonus, 300);
  assert.equal(g.run.shatters, 3);
  g.run.rows = [];
  g.advance(4.6);
  assert.equal(g.run.faith, 0);
  for (let i = 0; i < 5; i++) {
    g.run.rows = [{ ...wave(g.run.distance + 0.5), power: "faith" }];
    g.advance(c.step);
  }
  assert.equal(g.run.faith, 0);
  assert.equal(new Session(db).run.shields, 3);
});
test("Shield smashes a trial and keeps protecting the runner", () => {
  const r = new Run();
  r.faith = 6;
  r.rows = [wave(52)];
  r.trial.next = 0.01;
  r.advance(1.3);
  assert.equal(r.bonus, 100);
  assert.equal(r.shatters, 1);
  assert.ok(r.faith > 4);
  assert.equal(r.hit, null);
});
test("Solomon converts hazards once and pays one extra shekel per four", () => {
  const r = powered("Solomon");
  r.rows = [
    wave(2, "arch"),
    wave(5, "cart"),
    wave(8, "pillar"),
    wave(11, "barrel"),
  ];
  r.advance(0.02);
  assert.ok(r.rows.every((row) => row.gold === 2 && row.blocks[1] === null));
  r.advance(1);
  assert.equal(r.pickups, 4);
  assert.equal(r.coins, 5);
  assert.equal(r.events.smashed, 4);
});
test("Harvest collects three ranks on each lane without regeneration", () => {
  const r = powered("Ruth");
  assert.equal(r.magnetRange, c.magnetRange * 1.4);
  r.magnet = 8;
  r.rows = [wave(12)];
  r.advance(0.01);
  assert.equal(r.rows[0].gold, 511);
  r.advance(1.2);
  assert.equal(r.coins, 9);
  assert.equal(r.rows[0].gold, 0);
});
test("Foresight steers around a pillar and Rampart clears a wall", () => {
  const r = powered("Joseph");
  r.rows = [wave(5, "pillar")];
  r.advance(0.5);
  assert.notEqual(r.lane, 0);
  assert.equal(r.hit, null);
  assert.ok(r.velocity > c.startSpeed * 1.1);
  const n = powered("Nehemiah");
  n.rows = [wave(5, "pillar")];
  n.rows[0].blocks.fill("pillar");
  n.advance(0.5);
  assert.deepEqual(n.rows[0].blocks, [null, null, null]);
});
test("New hero passives and legacy quest ownership persist", () => {
  const db = store();
  db.setItem(
    totalsKey,
    JSON.stringify({ unlocked: ["Joseph", "Nehemiah", "Samson"] }),
  );
  db.setItem(
    "scripture.quests",
    JSON.stringify({ answers: 15, sea: 1000, torches: 3 }),
  );
  const s = new Session(db);
  assert.ok(s.choose("Joseph"));
  s.start();
  assert.equal(s.run.shields, 2);
  const n = new Session(db);
  for (const name of ["Deborah", "Peter", "Gideon", "Samson", "Nehemiah"])
    assert.ok(n.choose(name));
  n.start();
  n.activateShield();
  assert.equal(n.run.faith, 9);
});
test("Daily objectives pay once per UTC day, longest run and quiz streak persist independently", () => {
  const db = store();
  db.setItem("scripture.quests", JSON.stringify({ missions: 22, streak: 9 }));
  const g = new Session(db);
  g.start();
  g.run.rows = [];
  g.advance(110);
  assert.ok(g.unlocked.has("Joseph"));
  assert.equal(g.progress.missions, 23);
  for (let i = 0; i < 80; i++) {
    g.run.rows = [{ ...wave(g.run.distance + 0.4), coins: 255 }];
    g.advance(c.step);
  }
  assert.equal(g.progress.missions, 24);
  g.crash();
  g.advance(c.stumble);
  g.answer(g.question.correctIndex);
  assert.ok(g.unlocked.has("Nehemiah"));
  assert.ok(g.unlocked.has("Ruth"));
  g.advance(c.feedback);
  g.advance(c.countdown);
  g.run.rows = [];
  g.advance(2.1);
  g.crash();
  g.advance(c.stumble);
  assert.equal(g.remaining, 8);
  g.advance(8);
  const fresh = new Session(db);
  assert.equal(fresh.progress.streak, 0);
  assert.equal(fresh.progress.bestStreak, 10);
  const data = JSON.parse(db.getItem("scripture.quests"));
  data.day--;
  db.setItem("scripture.quests", JSON.stringify(data));
  const next = new Session(db);
  assert.equal(next.progress.dailyMetres, 0);
  assert.equal(next.progress.dailyCoins, 0);
  assert.equal(next.progress.dailyQuiz, 0);
  assert.equal(next.progress.missions, 25);
});
test("Curated rows offer jump, slide and a rolling barrel escape", () => {
  assert.ok(generate(15).blocks.every((x) => x === "cart"));
  assert.equal(spacing(16), 20);
  assert.ok(generate(16).blocks.every((x) => x === "arch"));
  const moving = generate(18);
  assert.equal(moving.blocks[moving.rolling], "barrel");
  assert.equal(moving.blocks.filter((x) => x === "pillar").length, 2);
});
test("Double trial requires both a lane change and a timed jump", () => {
  for (const actions of ["jump", "move", "both"]) {
    const r = new Run();
    r.distance = 820;
    r.speed = c.maxSpeed;
    r.rows = [wave(890)];
    r.trial.next = 820.01;
    r.advance(c.step);
    assert.ok(r.trial.double);
    if (actions !== "jump") r.input(r.trial.lane < 0 ? "left" : "right");
    r.advance(r.trial.remaining - c.rise);
    if (actions !== "move") r.input("jump");
    r.advance(0.35);
    assert.equal(r.hit, actions === "both" ? null : "INCOMING_TRIAL");
  }
});
