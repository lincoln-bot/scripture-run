// Advance the real simulation in a private test tab. No debug controls ship.
import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    ...devices["Pixel 5"],
    deviceScaleFactor: 1,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem("scripture.tutorial", "true");
    window.audio = { started: 0, disconnected: 0 };
    for (const proto of [
      OscillatorNode.prototype,
      AudioBufferSourceNode.prototype,
    ]) {
      for (const op of ["start", "disconnect"]) {
        const original = proto[op];
        proto[op] = function (...args) {
          audio[op === "start" ? "started" : "disconnected"]++;
          return original.apply(this, args);
        };
      }
    }
  });
  await page.route(/src\/main\.tsx/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace(
        "const game = new Session(",
        "const game = window.testGame = new Session(",
      )
      .replace(
        "game.advance(game.active ? motionBudget(elapsed) : elapsed);",
        "game.advance(window.step||0);window.step=0;window.probe={gl,hero,scene,cam};",
      );
    await route.fulfill({ response, body });
  });
  const safe = process.env.SAFE === "1";
  await page.goto(
    (process.env.URL || "http://localhost:3944/") + (safe ? "?safe=1" : ""),
  );
  await page.locator(".start:enabled").tap();
  await page.waitForSelector("#trial-alert", { state: "attached" });
  const shot = async (name) =>
    page.screenshot({
      path: "playtest-trial-" + (safe ? "cpu-" : "") + name + ".png",
    });
  const step = async (t) => {
    await page.evaluate((t) => (window.step = t), t);
    await page.waitForFunction(() => window.step === 0);
  };
  const start = await page.evaluate(() => {
    const r = testGame.run;
    r.shield = 100;
    r.advance((Math.sqrt(11.5 ** 2 + 0.68 * (r.trial.next - 1)) - 11.5) / 0.34);
    r.shield = r.faith = 0;
    return probe.gl.info?.programs?.length;
  });
  await step(0.1);
  await page.waitForSelector("#trial-alert:not(:empty)");
  await step(0.74);
  await shot("warning");
  assert.match(await page.locator("#trial-alert").innerText(), /JUMP!/);
  await step(0.21);
  await page.keyboard.press("ArrowUp");
  await step(0.27);
  await shot("bonus");
  assert.match(
    await page.locator("#trial-alert").innerText(),
    /75 Overcame Trial/,
  );
  const stats = await page.evaluate(() => {
    const r = testGame.run;
    r.shield = 10000;
    for (let i = 0; i < 48; i++) r.advance(100);
    return r.distance;
  });
  assert.ok(stats > 100000);
  await step(0.03);
  const report = await page.evaluate(() => {
    const { scene, hero, cam, gl } = probe;
    let max = 0;
    scene.traverse((o) => {
      max = Math.max(max, Math.abs(o.matrixWorld.elements[14]));
    });
    return {
      z: hero.body.position.z,
      cam: cam.current.position.z,
      max,
      programs: gl.info?.programs?.length,
    };
  });
  console.log("distance", stats, "local scene", report);
  assert.equal(report.z, 0);
  assert.ok(report.cam < 10 && report.max < 180);
  assert.equal(report.programs, start);
  await page.evaluate(() => {
    const r = testGame.run;
    if (r.trial.active) r.advance(1.3);
    for (let i = 0; i < 3000 && !r.trial.active; i++) r.advance(0.02);
    if (!r.trial.active) throw Error("missing distant trial");
    r.shield = r.faith = 0;
  });
  await step(0.83);
  await page.waitForSelector(".ledger.long-run");
  await shot("far");
  assert.ok(
    await page.evaluate(() => {
      const rect = (id) => document.getElementById(id).getBoundingClientRect();
      return (
        rect("score").right < rect("distance").left &&
        rect("distance").right + 10 < rect("coins").left
      );
    }),
    "Long run counters overlap",
  );
  await step(0.5);
  assert.equal(await page.evaluate(() => testGame.phase), "stumbling");
  await step(0.81);
  await page.waitForSelector("main[data-phase=quiz]");
  await page.waitForTimeout(1100);
  const audio = await page.evaluate(() => window.audio);
  console.log(audio);
  assert.ok(audio.started > 0);
  assert.equal(audio.started, audio.disconnected);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
