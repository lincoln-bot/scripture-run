import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    ...devices["Pixel 5"],
    deviceScaleFactor: 1,
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(60000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 130));
  });
  await p.addInitScript(() => {
    window.pulses = [];
    navigator.vibrate = (n) => {
      pulses.push(n);
      return true;
    };
    localStorage.setItem("covenant.low", "1");
  });
  // Hold the simulation clock in this test tab while real R3F frames render.
  await p.route(/src\/main\.tsx/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace(
        "const game = new Session(",
        "const game = window.testGame = new Session(",
      )
      .replace(
        "game.advance(game.active ? motionBudget(elapsed) : elapsed);",
        "game.advance(window.step||0);window.step=0;",
      )
      .replace(
        "fx.sparks.update(dt, reset);",
        "fx.sparks.update(dt, reset);if(fx.sparks.mesh.count===fx.sparks.mesh.instanceMatrix.count) window.bigBurst=game.revives;",
      );
    await route.fulfill({ response, body });
  });
  await p.goto(process.env.URL || "http://localhost:3763");
  const shot = async (name) => {
    await p.screenshot({ path: "playtest-studio-" + name + ".png" });
    console.log(name);
  };
  const frame = () =>
    p.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done(true))),
        ),
    );
  const step = async (n) => {
    await p.evaluate((t) => (window.step = t), n);
    await frame();
  };
  await p.waitForSelector(".start:enabled");
  await p.locator('[aria-label="Settings"]').tap();
  await p.locator('input[aria-label="SFX"]').fill("24");
  await p.locator('input[aria-label="Music"]').fill("62");
  await p.getByText("Vibration", { exact: false }).first().tap();
  await shot("settings");
  assert.deepEqual(
    await p.evaluate(() => [
      localStorage.getItem("scripture.music"),
      localStorage.getItem("scripture.sfx"),
      localStorage.getItem("covenant.noVibration"),
    ]),
    ["0.62", "0.24", "1"],
  );
  await p.getByText("Done", { exact: true }).tap();
  await p.locator(".start:enabled").tap();
  await p.waitForSelector(".raceHud");
  await step(0.9);
  await p.waitForSelector("#swipe-coach:visible");
  await shot("city");
  await p.locator('[aria-label="Pause"]').tap();
  await p.locator(".start").tap();
  await p.waitForSelector("#resume-count");
  for (const n of [3, 2, 1]) {
    assert.equal(await p.locator("#resume-count").textContent(), String(n));
    await step(1);
  }
  await p.waitForSelector(".raceHud");
  for (const [d, kind] of [
    [744, "gate"],
    [850, "sea"],
    [1600, "sinai"],
    [1610, "launch"],
  ]) {
    await p.evaluate(
      ([d, kind]) => {
        const r = testGame.run;
        r.speed = 21;
        r.distance = d;
        for (const [i, row] of r.rows.entries()) row.z = d + 9 + i * 18;
        const a = r.rows[0];
        a.trail = 1;
        a.coins = 0;
        a.arc = false;
        a.missed = 0;
        a.ramp = kind !== "sea";
        a.rolling = a.ramp ? -1 : 1;
        a.blocks = [null, a.ramp ? null : "barrel", null];
        if (kind === "launch") {
          r.launch = d - 6;
          r.air = 0.21;
          r.y = 3.35;
          a.z = d - 6;
          a.coins = 31;
        }
      },
      [d, kind],
    );
    await frame();
    await frame();
    await shot(kind);
  }
  await p.evaluate(() => testGame.crash());
  assert.deepEqual(await p.evaluate(() => pulses), []);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
