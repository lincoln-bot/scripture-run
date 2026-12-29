import assert from "node:assert/strict";
import test from "node:test";
import {
  challengeLink,
  parseChallenge,
  validName,
} from "../src/lib/challenge.ts";

test("challenge links round-trip Unicode, spaces, distance and anonymous names", () => {
  const origin = "https://play.example";
  const link = challengeLink(origin, "Éli Run", 420.99);
  assert.equal(link, origin + "/?rival=%C3%89li%20Run&target=420");
  assert.deepEqual(parseChallenge(new URL(link).search), {
    rival: "Éli Run",
    target: 420,
  });
  assert.equal(
    challengeLink(origin, "", 21),
    origin + "/?rival=Runner&target=21",
  );
});
test("malformed and unsafe challenges are ignored", () => {
  for (const value of ["", "0", "-1", "10x", "5.4", "2e3", "2147483648"])
    assert.equal(parseChallenge("?rival=David&target=" + value), null);
  for (const name of [
    "",
    " ",
    "<script>",
    "12345678901234567",
    "s.h.i.t",
    "🧨",
    "Bob\u202e",
  ]) {
    assert.equal(validName(name), false);
    assert.equal(
      parseChallenge("?rival=" + encodeURIComponent(name) + "&target=100"),
      null,
    );
  }
  assert.ok(validName("1234567890123456"));
});
