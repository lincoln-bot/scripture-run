import test from "node:test";
import assert from "node:assert/strict";
import { Session, totalsKey, historyKey } from "../src/session.ts";
import { questions } from "../src/data/bibleQuestions.ts";
import { config as c } from "../src/config.ts";

function storage() {
  const data = new Map();
  return {
    writes: 0,
    getItem: (k) => data.get(k),
    setItem(k, v) {
      if (k === totalsKey) this.writes++;
      data.set(k, v);
    },
  };
}
function ask(g) {
  g.crash();
  g.advance(0.8);
  assert.equal(g.phase, "quiz");
  return g.question.correctIndex;
}
function revive(g) {
  g.answer(ask(g));
  g.advance(1.5);
  assert.equal(g.phase, "countdown");
  g.advance(1.5);
  assert.equal(g.phase, "running");
}
test("a real collision freezes the run, ignores duplicates and resumes protected", () => {
  const events = [],
    g = new Session(storage(), (e) => events.push(e));
  g.advance(3);
  assert.equal(g.run.distance, 0);
  g.start();
  g.advance(3);
  assert.equal(g.phase, "stumbling");
  const snapshot = () => [g.score, g.run.distance, g.run.speed, g.run.coins];
  const before = snapshot();
  g.crash();
  g.advance(0.79);
  assert.equal(g.phase, "stumbling");
  g.advance(0.01);
  assert.equal(g.question.difficulty, "easy");
  g.input("jump");
  g.answer(g.question.correctIndex);
  g.answer(-1);
  assert.ok(g.saved);
  assert.equal(g.run.hit, null);
  for (const row of g.run.rows.filter((r) => r.z <= g.run.distance + 25))
    assert.ok(row.blocks.every((k) => !k));
  assert.ok(g.run.rows[2].blocks.includes("pillar"));
  g.advance(1.5);
  g.input("left");
  g.advance(1.5);
  assert.deepEqual(snapshot(), before);
  assert.equal(g.run.shield, 2);
  assert.equal(g.run.queue.length, 0);
  g.run.rows[1].blocks[1] = "pillar";
  g.advance(1.99);
  g.crash();
  assert.equal(g.phase, "running");
  g.advance(0.02);
  assert.equal(g.run.shield, 0);
  assert.deepEqual(events, ["trip", "correct"]);
});
test("two revives then immediate capture and one deposit per completed run", () => {
  const s = storage(),
    events = [],
    g = new Session(s, (e) => events.push(e));
  g.start();
  g.advance(1);
  revive(g);
  g.advance(2.01);
  const first = g.question.id;
  revive(g);
  assert.notEqual(g.question.id, first);
  assert.equal(g.question.difficulty, "hard");
  g.advance(2.01);
  g.crash();
  assert.equal(g.phase, "caught");
  g.advance(c.caught);
  assert.equal(g.phase, "gameOver");
  g.advance(100);
  g.crash();
  assert.deepEqual(events, ["trip", "correct", "trip", "correct", "caught"]);
  assert.equal(s.writes, 1);
  const coins = g.run.coins,
    score = g.score;
  const fresh = new Session(s);
  assert.equal(fresh.bank, coins);
  assert.equal(fresh.high, score);
  g.start();
  assert.equal(g.revives, 0);
  assert.equal(g.run.speed, c.startSpeed);
  assert.equal(g.run.distance, 0);
  assert.equal(g.run.shield, 0);
  assert.equal(g.run.rows[0].blocks[1], "barrel");
  g.answer((ask(g) + 1) % 4);
  g.advance(1.5);
  g.advance(c.caught);
  assert.equal(s.writes, 2);
  assert.equal(g.high, score);
  assert.equal(g.bank, coins);
});
test("pause freezes movement and quiz time, timeout locks answers", () => {
  const events = [],
    g = new Session(storage(), (e) => events.push(e));
  g.start();
  g.pause(true);
  g.advance(30);
  assert.equal(g.run.distance, 0);
  g.pause(false);
  g.advance(c.resumeSeconds);
  const index = ask(g);
  g.advance(9.9);
  g.pause(true);
  g.advance(50);
  g.answer(index);
  assert.equal(g.selected, null);
  g.pause(false);
  g.advance(c.resumeSeconds);
  g.advance(0.1);
  g.answer(index);
  assert.equal(g.selected, -1);
  g.advance(c.feedback);
  assert.equal(g.phase, "caught");
  g.advance(c.caught);
  assert.equal(g.phase, "gameOver");
  assert.deepEqual(events, ["trip", "wrong", "caught"]);
});
test("no repeats over reloads, including repeated first-question failures", () => {
  const s = storage();
  for (let cycle = 0; cycle < 3; cycle++) {
    const ids = new Set();
    for (let i = 0; i < questions.length; i++) {
      const g = new Session(s);
      g.start();
      ask(g);
      const q = g.question;
      assert.equal(
        q.options[q.correctIndex],
        questions.find((x) => x.id === q.id).options[
          questions.find((x) => x.id === q.id).correctIndex
        ],
      );
      assert.equal(new Set(q.options).size, 4);
      ids.add(q.id);
    }
    assert.equal(ids.size, questions.length);
  }
});
test("no repeats within a run when the pool rolls over", () => {
  const s = storage();
  for (let i = 0; i < questions.length - 1; i++) {
    const g = new Session(s);
    g.start();
    ask(g);
  }
  const g = new Session(s);
  g.start();
  revive(g);
  const id = g.question.id;
  g.advance(2.1);
  ask(g);
  assert.notEqual(g.question.id, id);
});

test("review sheet matches all distinct questions and references", async () => {
  const { readFile } = await import("node:fs/promises");
  const review = await readFile(
    new URL("../QUESTIONS_REVIEW.md", import.meta.url),
    "utf8",
  );
  assert.ok(questions.length >= 120);
  assert.equal(
    new Set(questions.map((q) => q.question)).size,
    questions.length,
  );
  for (const q of questions) {
    assert.match(q.book, /^(?:[123] )?[A-Za-z ]+$/);
    assert.ok(q.chapter > 0 && q.verse > 0);
    assert.equal(q.options.length, 4);
    assert.ok(
      Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex < 4,
    );
    const expected = [
      q.id,
      q.difficulty,
      q.question,
      q.options[q.correctIndex],
      q.book + " " + q.chapter + ":" + q.verse,
    ].join(" | ");
    assert.ok(review.includes(expected), expected);
  }
});
test("legacy balances, prices, ownership and selection persist with the run deposit", () => {
  const s = storage();
  s.setItem(totalsKey, JSON.stringify({ coins: 9500, high: 400 }));
  const g = new Session(s);
  assert.equal(g.runner.name, "David");
  for (const [name, balance] of [
    ["Samson", 8000],
    ["Daniel", 5000],
    ["Jonah", 0],
  ]) {
    assert.ok(g.choose(name));
    assert.ok(g.choose(name));
    assert.equal(g.bank, balance);
  }
  assert.equal(g.choose("Invalid"), false);
  g.start();
  assert.equal(g.choose("David"), false);
  g.advance(1);
  g.answer((ask(g) + 1) % 4);
  g.advance(c.feedback);
  g.advance(c.caught);
  const fresh = new Session(s);
  assert.equal(fresh.runner.name, "Jonah");
  assert.equal(fresh.unlocked.size, 4);
  assert.equal(fresh.high, 400);
  assert.equal(fresh.bank, g.run.coins);
  const empty = new Session(storage());
  assert.equal(empty.choose("Samson"), false);
  assert.equal(empty.runner.name, "David");
});

test("legacy seen IDs are excluded and reload continues the stored deck", () => {
  const store = storage();
  store.setItem(
    historyKey,
    JSON.stringify(questions.slice(0, 40).map((q) => q.id)),
  );
  const first = new Session(store);
  first.start();
  ask(first);
  const { deck } = JSON.parse(store.getItem(historyKey));
  assert.equal(deck.length, questions.length - 41);
  assert.ok(deck.every((id) => id > 40));
  const second = new Session(store);
  second.start();
  ask(second);
  assert.equal(second.question.id, deck[0]);
});
test("all coin heroes retain purchases after reloading and reselecting", () => {
  const store = storage();
  store.setItem(totalsKey, JSON.stringify({ coins: 142500 }));
  let balance = 142500;
  for (const [name, cost] of Object.entries({
    David: 0,
    Samson: 1500,
    Daniel: 3000,
    Jonah: 5000,
    Moses: 8000,
    Elijah: 12000,
    Esther: 16000,
    Paul: 22000,
    Joshua: 30000,
    Solomon: 45000,
  })) {
    const g = new Session(store);
    assert.ok(g.choose(name));
    balance -= cost;
    assert.equal(g.bank, balance);
    const reloaded = new Session(store);
    assert.equal(reloaded.runner.name, name);
    assert.ok(reloaded.choose(name));
    assert.equal(reloaded.bank, balance);
  }
  assert.equal(new Session(store).unlocked.size, 10);
});

test("only a strictly better finished run gets a record card", () => {
  const g = new Session(storage());
  for (const [score, record] of [
    [32, true],
    [32, false],
    [6, false],
    [33, true],
  ]) {
    g.start();
    assert.equal(g.isNewRecord, false);
    g.run.distance = score;
    g.revives = c.maxRevives;
    g.crash();
    g.advance(c.caught);
    assert.equal(g.phase, "gameOver");
    assert.equal(g.isNewRecord, record);
  }
});
