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
    localStorage.setItem("scripture.tutorial", "true");
    localStorage.setItem("covenant.mute", "1");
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
      );
    await route.fulfill({ response, body });
  });
  await p.goto(process.env.URL || "http://localhost:3921");
  const shot = async (name) => {
    await p.screenshot({ path: "playtest-faith-" + name + ".png" });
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
  await p.locator(".start:enabled").tap();
  await p.waitForSelector("#faith-power");
  await p.evaluate(() => {
    const r = testGame.run;
    r.events.charge = 25;
    r.rows[0].relic = "scroll";
    r.rows[0].blocks.fill(null);
    r.rows[0].z = 7;
    r.rows[1].z = 19;
    r.rows[1].blocks[1] = "pillar";
  });
  await frame();
  await shot("ready");
  await p.locator("#faith-power").tap();
  await step(0.18);
  assert.equal(await p.evaluate(() => testGame.run.events.active), "David");
  await shot("stone");
  await p.evaluate(() => {
    const r = testGame.run;
    r.events.remaining = 0;
    r.events.charge = 25;
    r.distance = 999.95;
    r.speed = 21;
    r.rows.forEach((row, i) => {
      row.z = 1028 + 18 * i;
      row.blocks.fill(null);
      row.trail = 1;
      row.relic = null;
      if (i < 3) r.events.decorate(row);
    });
  });
  await step(0.61);
  await shot("surge");
  assert.match(await p.locator("#surge-warning").textContent(), /CHASER SURGE/);
  await p.evaluate(() => {
    const target = document.elementFromPoint(178, 420);
    for (let i = 1; i <= 2; i++) {
      const t = new Touch({
        identifier: i,
        target,
        clientX: 178,
        clientY: 420,
      });
      for (const type of ["touchstart", "touchend"])
        target.dispatchEvent(
          new TouchEvent(type, {
            changedTouches: [t],
            bubbles: true,
            cancelable: true,
          }),
        );
    }
  });
  assert.equal(await p.evaluate(() => testGame.run.events.active), "David");
  for (const name of ["Joshua", "Deborah", "Peter", "Gideon"]) {
    await p.evaluate(
      (name) =>
        localStorage.setItem(
          "covenant.totals",
          JSON.stringify({ runner: name, unlocked: [name] }),
        ),
      name,
    );
    await p.reload();
    await p.locator(".start:enabled").tap();
    await p.waitForSelector("#faith-power");
    await p.evaluate(() => (testGame.run.events.charge = 25));
    await p.keyboard.press("f");
    await step(0.6);
    assert.equal(await p.evaluate(() => testGame.run.events.active), name);
    await shot(name);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
