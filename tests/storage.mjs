import { test } from "node:test";
import assert from "node:assert/strict";
import { safeStorage as store } from "../src/utils/safeStorage.ts";
import { Session } from "../src/session.ts";
test("blocked storage keeps a playable session and remembers the trivia deck", () => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw Error("blocked");
    },
  });
  const game = new Session(store);
  game.start();
  game.crash();
  game.advance(1);
  assert.ok(game.question);
  const deck = store.getItem("covenant.seen");
  assert.ok(deck);
  assert.equal(store.temporary, true);
  new Session(store);
  assert.equal(store.getItem("covenant.seen"), deck);
  store.removeItem("covenant.seen");
  assert.equal(store.getItem("covenant.seen"), null);
});
test("failed writes and removals take priority over stale readable storage", () => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem() {
        return "old";
      },
      setItem() {
        throw Error("quota");
      },
      removeItem() {
        throw Error("quota");
      },
    },
  });
  assert.equal(store.getItem("score"), "old");
  store.setItem("score", "new");
  assert.equal(store.getItem("score"), "new");
  store.removeItem("score");
  assert.equal(store.getItem("score"), null);
});
