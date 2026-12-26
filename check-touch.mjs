import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    ...devices["Pixel 5"],
    deviceScaleFactor: 3,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  // Observe inputs only in this test's dev tab. Leave the real gesture handlers in place.
  await p.route(/src\/main\.tsx/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "const game = new Session(",
      "const game = window.testGame = new Session(",
    );
    await route.fulfill({ response, body });
  });
  await p.goto((process.env.URL || "http://localhost:3553/") + "?safe=1");
  await p.locator(".start:enabled").tap();
  await p.waitForSelector("main[data-phase=running]");
  await p.evaluate(() => {
    const g = window.testGame;
    g.run.shield = 50;
    const input = g.input.bind(g);
    window.actions = [];
    window.events = [];
    g.input = (a) => {
      actions.push(a);
      input(a);
    };
    for (const type of ["touchstart", "touchmove"])
      window.addEventListener(type, (e) =>
        events.push([type, e.defaultPrevented]),
      );
  });
  const c = await p.context().newCDPSession(p);
  const finger = (type, x = 190, y = 440) =>
    c.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y }],
    });
  const read = () => p.evaluate(() => window.actions);
  await finger("touchStart");
  await finger("touchMove", 210);
  assert.deepEqual(await read(), []);
  await finger("touchMove", 225);
  await p.waitForFunction(() => testGame.run.lane === 1);
  assert.deepEqual(await read(), ["right"]);
  await finger("touchMove", 95);
  await finger("touchMove", 95, 240);
  await finger("touchEnd");
  assert.deepEqual(await read(), ["right"]);
  for (let i = 0; i < 2; i++) {
    await finger("touchStart");
    await finger("touchMove", 120);
    await finger("touchEnd");
  }
  await p.waitForFunction(() => testGame.run.lane === -1);
  await finger("touchStart");
  await finger("touchMove", 190, 330);
  await p.waitForFunction(() => testGame.run.y > 0);
  await finger("touchEnd");
  await finger("touchStart");
  await finger("touchMove", 190, 515);
  await p.waitForFunction(() => testGame.run.slide > 0 && testGame.run.y === 0);
  await finger("touchEnd");
  assert.deepEqual(await read(), ["right", "left", "left", "jump", "slide"]);
  assert.ok(
    await p.evaluate(() => events.length > 5 && events.every((e) => e[1])),
  );
  for (const [width, height] of [
    [360, 740],
    [740, 360],
  ]) {
    await p.setViewportSize({ width, height });
    const sizes = await p
      .locator("button:visible")
      .evaluateAll((nodes) =>
        nodes.map((n) => [
          n.offsetWidth,
          n.offsetHeight,
          getComputedStyle(n).touchAction,
        ]),
      );
    assert.ok(
      sizes.length >= 2 &&
        sizes.every(([w, h, a]) => w >= 48 && h >= 48 && a === "manipulation"),
      JSON.stringify(sizes),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Held gesture, rapid reversal, buffered second lane, drop, browser cancellation and HUD targets passed",
  );
} finally {
  await browser.close();
}
