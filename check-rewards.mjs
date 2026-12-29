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
  await p.goto(process.env.URL || "http://localhost:3553");
  await p.locator(".start:enabled").tap();
  await p.waitForSelector(".raceHud");
  const frame = async () =>
    p.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done(true))),
        ),
    );
  const shot = async (label) => {
    await frame();
    await p.screenshot({ path: "playtest-juice-" + label + ".png" });
    console.log(label);
  };
  await p.waitForTimeout(3000);
  for (const [distance, type] of [
    [0, "magnet"],
    [500, "faith"],
    [1000, "blessing"],
  ]) {
    await p.evaluate(
      ([d, power]) => {
        const r = testGame.run;
        for (const [i, row] of r.rows.entries()) row.z = d + 8 + i * 18;
        r.distance = d;
        r.rows[0].trail = 0;
        r.rows[0].power = power;
        r.rows[0].blocks = [null, "barrel", null];
        r.rows[0].coins = 63;
        r.rows[0].missed = 0;
        r.rows[0].arc = true;
        r.streak = Math.min(18, d / 50);
        r.coins = Math.floor(d / 3);
      },
      [distance, type],
    );
    await shot(type);
    await p.evaluate(() => {
      const r = testGame.run;
      r.rows[0].trail = 1;
      r.rows[0].z = r.distance + 0.9;
      window.step = 0.02;
    });
    await frame();
    assert.ok(await p.evaluate((type) => testGame.run[type] > 0, type));
  }
  await p.evaluate(() => {
    window.step = 0.05;
  });
  await shot("shatter");
  assert.equal(await p.evaluate(() => testGame.run.shatters), 1);
  await p.evaluate(() => {
    testGame.crash();
  });
  assert.deepEqual(await p.evaluate(() => pulses), [25, 25, 25, 65]);
  assert.equal(await p.evaluate(() => window.bigBurst), 0);
  await p.evaluate(() => (window.step = 0.81));
  await frame();
  await p.evaluate(() => {
    testGame.answer(testGame.question.correctIndex);
    window.step = 1.51;
  });
  await frame();
  await p.evaluate(() => (window.step = 1.51));
  await frame();
  assert.equal(await p.evaluate(() => testGame.active), true);
  assert.equal(await p.evaluate(() => window.bigBurst), 1);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
