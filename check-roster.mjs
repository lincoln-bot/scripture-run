import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({
  viewport: { width: 360, height: 704 },
  hasTouch: true,
});
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e);
  console.error(e);
});
p.on("console", (m) => {
  if (m.type() === "error") console.error(m.text());
});
await p.addInitScript(() => {
  if (!localStorage.getItem("covenant.totals")) {
    localStorage.setItem(
      "covenant.totals",
      JSON.stringify({ coins: 3000, high: 175 }),
    );
    localStorage.setItem("covenant.low", "1");
  }
  window.sounds = [];
  window.lines = [];
  if (window.speechSynthesis)
    window.speechSynthesis.speak = (utterance) =>
      window.lines.push(utterance.text);
  window.tones = [];
  const tone = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...args) {
    window.tones.push(this.type);
    return tone.apply(this, args);
  };

  const proto = AudioBufferSourceNode.prototype,
    start = proto.start;
  proto.start = function (...args) {
    window.sounds.push(this.buffer.duration);
    return start.apply(this, args);
  };
});
const tap = (text) => p.getByRole("button", { name: text, exact: true }).tap();
const shot = async (n) => {
  await p.waitForTimeout(1050);
  await p.screenshot({ path: "playtest-" + n + ".png" });
};
try {
  await p.goto(process.env.URL || "http://localhost:3000");
  await shot("home");
  await tap("Choose runner");
  await shot("David");
  await tap("Back to menu");
  await tap("Mute");
  await tap("Unmute");
  await tap("Settings");
  await p.locator(".settings .option").nth(1).tap();
  await tap("Done");
  assert.equal(
    await p.evaluate(() => localStorage.getItem("covenant.short")),
    "1",
  );

  for (const [name, cost] of [
    ["Samson", 500],
    ["Daniel", 1000],
    ["Jonah", 1500],
  ]) {
    await tap("Choose runner");
    await tap("Next runner");
    await p.getByRole("heading", { name }).waitFor();
    await shot(name);
    await p.locator(".selectRunner").tap();
    await p.getByRole("button", { name: "Choose runner" }).waitFor();
    const stats = await p.evaluate(() =>
      JSON.parse(localStorage.getItem("covenant.totals")),
    );
    console.log(stats);
    assert.equal(stats.runner, name);
    await tap("Start run");
    await p.waitForFunction(
      () => +document.querySelector("#distance").textContent >= 2,
    );
    await shot(name + "-chase");
    console.log("sounds", await p.evaluate(() => window.sounds));
    assert.ok(await p.evaluate(() => window.sounds.some((s) => s >= 30)));
    if (name === "Samson") {
      await p.waitForSelector("main[data-phase=quiz]", { timeout: 60000 });
      console.log(
        await p.evaluate(() => ({ tones: window.tones, lines: window.lines })),
      );
      assert.ok(await p.evaluate(() => window.tones.length >= 12));
    }
    await p.reload();
  }
  await tap("Choose runner");
  await p.getByRole("heading", { name: "Jonah" }).waitFor();
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("covenant.totals")).coins,
    ),
    0,
  );
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
