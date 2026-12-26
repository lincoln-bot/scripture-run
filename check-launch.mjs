import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const base = process.env.URL || "http://localhost:3554";
try {
  for (const [name, path, width, height] of [
    ["portrait", "/?safe=1", 390, 820],
    ["landscape", "/android.html?starter=1", 740, 360],
    ["desktop", "/", 1280, 760],
  ]) {
    const options = {
      ...devices["Pixel 5"],
      viewport: { width, height },
      deviceScaleFactor: 1,
    };
    const splash = await browser.newPage({
      ...options,
      javaScriptEnabled: false,
    });
    await splash.goto(base + path);
    await splash.locator("#launch").waitFor();
    assert.ok(
      await splash
        .locator("#launch img")
        .evaluate(
          (img) => img.naturalWidth > 0 && img.src.startsWith("data:image/"),
        ),
    );
    assert.equal(await splash.locator("#launch a").isVisible(), false);
    assert.doesNotMatch(await splash.locator("body").innerText(), /Loading/i);
    await splash.screenshot({ path: "playtest-launch-" + name + ".png" });
    await splash.close();
    const page = await browser.newPage({
      ...options,
      reducedMotion: name === "landscape" ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + path);
    await page.locator("#launch").waitFor({ state: "hidden" });
    await page.locator(".start:enabled").tap();
    await page.waitForFunction(
      () => Number(document.getElementById("distance")?.textContent) > 1,
    );
    assert.deepEqual(errors, []);
    console.log(name, "inline emblem, transition and play passed");
    await page.close();
  }
} finally {
  await browser.close();
}
