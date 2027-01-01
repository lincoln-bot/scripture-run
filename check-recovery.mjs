// Test the built game, never a debug-only recovery path.
import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const url = process.env.URL || "http://127.0.0.1:3986/";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  for (const failure of ["entry", "driver"]) {
    const p = await browser.newPage({
      ...devices["Pixel 5"],
      deviceScaleFactor: 1,
      viewport: { width: 320, height: 580 },
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(45000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    if (failure === "entry") {
      await p.route(/\/assets\/index-.*\.js$/, (r) => r.abort());
    } else {
      await p.addInitScript(() => {
        const gl = WebGL2RenderingContext.prototype;
        const draw = gl.drawArrays;
        gl.drawArrays = function (...args) {
          if (window.fail) {
            window.fail = false;
            throw Error("simulated GPU failure");
          }
          return draw.apply(this, args);
        };
      });
    }
    await p.goto(url);
    await p.locator(".start:enabled").waitFor();
    if (failure === "entry") assert.match(p.url(), /android.html/);
    else
      assert.equal(
        await p.evaluate(
          () => !!document.querySelector("canvas").getContext("webgl2"),
        ),
        true,
      );
    await p.locator(".start").tap();
    if (failure === "driver") {
      await p.evaluate(() => {
        window.fail = true;
      });
      await p.waitForSelector("main[data-paused=true] .start:enabled");
      await p.locator(".start").tap();
    }
    await p.waitForFunction(
      () => Number(document.getElementById("distance")?.innerText) > 2,
    );
    assert.equal(
      await p.evaluate(
        () => !!document.querySelector("canvas").getContext("2d"),
      ),
      true,
    );
    assert.deepEqual(errors, []);
    console.log(failure, "recovered and running");
    await p.close();
  }
} finally {
  await browser.close();
}
