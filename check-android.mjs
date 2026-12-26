import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ ...devices["Pixel 5"], deviceScaleFactor: 2.75 });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("ERROR", e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 300));
  });
  if (process.env.BUNDLED) {
    // Only the HTML document can reach the server. Keep blob URLs local.
    await p.route(/^https?:/, (route) =>
      route.request().isNavigationRequest() ? route.continue() : route.abort(),
    );
    await p.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Disabled", "SecurityError");
        },
      });
      Element.prototype.getAnimations = undefined;
    });
  }
  if (process.env.NOGL || process.env.BUNDLED)
    await p.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === "webgl2" ? null : orig.call(this, type, ...args);
      };
    });
  await p.goto(
    process.env.URL ||
      (process.env.BUNDLED
        ? "http://localhost:3554/android.html?starter=1"
        : "http://localhost:3554"),
  );
  await p.waitForSelector(".start");
  console.log(
    await p.evaluate(() => [
      navigator.userAgent,
      document.querySelector("canvas")?.width,
      document.querySelector(".start").getBoundingClientRect().toJSON(),
    ]),
  );
  await p.waitForSelector(".start:enabled");
  await p.screenshot({
    path:
      "playtest-android-" +
      (process.env.NOGL || process.env.BUNDLED ? "cpu" : "gpu") +
      ".png",
  });
  await p.locator(".start").tap({ timeout: 45000 });
  await p.waitForSelector("main[data-phase=running]");
  await p.waitForFunction(
    () => Number(document.querySelector("#distance")?.textContent) > 0,
    null,
    { timeout: 60000 },
  );
  console.log(
    "running",
    await p.evaluate(() => [
      document.querySelector("canvas").width,
      document.querySelector("#distance").textContent,
    ]),
  );
  const c = await p.context().newCDPSession(p);
  for (const [type, x] of [
    ["touchStart", 225],
    ["touchMove", 119],
    ["touchEnd", 0],
  ])
    await c.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x ? [{ x, y: 477 }] : [],
    });
  await p.waitForFunction(
    () => Number(document.querySelector("#distance")?.textContent) > 22,
    null,
    { timeout: 70000 },
  );
  console.log("passed first barrel via swipe");
  if (process.env.BUNDLED) {
    await p.waitForSelector("main[data-phase=quiz]", { timeout: 30000 });
    console.log("Reached quiz with secondary HTTP requests blocked");
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
