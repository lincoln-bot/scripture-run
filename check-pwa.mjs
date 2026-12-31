import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const launch = {
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
};
const base = process.env.URL || "http://localhost:3554";
const ctx = await chromium.launchPersistentContext("", {
  ...launch,
  ...devices["Pixel 5"],
  deviceScaleFactor: 1,
});

try {
  const errors = [];
  ctx.on("page", (page) =>
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message.slice(0, 200));
    }),
  );
  const p = await ctx.newPage();
  p.on("console", (msg) => {
    if (msg.type() === "error") console.log(msg.text().slice(0, 150));
  });
  await p.goto(base + "/?safe=1");
  await p.waitForSelector(".start:enabled");
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, {
    timeout: 60000,
  });
  const c = await ctx.newCDPSession(p);
  const { installabilityErrors: issues } = await c.send(
    "Page.getInstallabilityErrors",
  );
  console.log("Installability", issues);
  assert.deepEqual(issues, []);
  const manifest = await c.send("Page.getAppManifest");
  assert.deepEqual(manifest.errors, []);
  const app = JSON.parse(manifest.data);
  assert.equal(app.name, "Scripture Run");
  assert.equal(app.short_name, app.name);
  assert.equal(await p.title(), app.name);
  assert.equal(await p.locator("h1").textContent(), app.name);
  const cache = await p.evaluate(async () => {
    const lists = await Promise.all(
      (await caches.keys()).map(async (key) =>
        (await (await caches.open(key)).keys()).map(
          (req) => new URL(req.url).pathname,
        ),
      ),
    );
    return lists.flat();
  });
  console.log("Cached files", cache.length);
  for (const file of [
    "index.html",
    "android.html",
    "manifest.webmanifest",
    "audio/playlist/playlist.json",
    "audio/playlist/sub_clair-energetic-628156.mp3",
    "audio/playlist/businessstar-draupadix27s-challenge-377873.mp3",
    "audio/playlist/ivantraveso-competition-music-challenge-music-129796.mp3",
    "audio/playlist/alexgrohl-energetic-action-sport-500409.mp3",
    "audio/playlist/atlasaudio-energetic-593044.mp3",
    "icon-192.png",
    "icon-maskable-512.png",
    ...(process.env.SITE ? ["models/David.glb"] : []),
    "models/compact/David.glb",
    "art/Lions.glb",
  ])
    assert.ok(cache.includes("/" + file), file);
  await p.evaluate(() => {
    window.prompts = 0;
    const e = new Event("beforeinstallprompt", { cancelable: true });
    Object.assign(e, {
      prompt: async () => {
        window.prompts++;
      },
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(e);
  });
  await p.locator(".install").waitFor();
  await p.screenshot({ path: "playtest-pwa.png" });
  await p.locator(".install").tap();
  assert.equal(await p.evaluate(() => window.prompts), 1);
  await p.locator(".install").waitFor({ state: "hidden" });
  await ctx.setOffline(true);
  for (const path of [
    "/",
    "/android.html?starter=1&perf=1",
    "/play/again?safe=1",
    "/?rival=David&target=12&safe=1",
  ]) {
    const tab = await ctx.newPage();
    const r = await tab.goto(base + path);
    assert.ok(r.fromServiceWorker(), path);
    await tab.waitForSelector(".start:enabled");
    if (path.includes("rival")) {
      await tab.locator(".rival-banner").waitFor();
      await tab.locator(".board-button").tap();
      await tab.locator(".board-state").waitFor();
      assert.match(await tab.locator(".board-state").innerText(), /Offline/);
      await tab.locator(".board-title button").tap();
    }
    const range = await tab.evaluate(async () => {
      const res = await fetch(
        "/audio/playlist/businessstar-draupadix27s-challenge-377873.mp3",
        {
          headers: { Range: "bytes=12-45" },
        },
      );
      return [res.status, (await res.arrayBuffer()).byteLength];
    });
    assert.deepEqual(range, [206, 34]);
    await tab.locator(".start").tap();
    await tab.waitForSelector("main[data-phase=quiz]");
    console.log("Offline launch, ranged audio and quiz passed", path);
    await tab.close();
  }
  await ctx.setOffline(false);
  await p.close();
  const desktop = await ctx.newPage();
  await desktop.setViewportSize({ width: 1280, height: 760 });
  await desktop.addInitScript(
    (ua) => Object.defineProperty(navigator, "userAgent", { value: ua }),
    devices["Desktop Chrome"].userAgent,
  );
  // Chromium's media emulation does not expose display-mode. Supply a
  // controllable MediaQueryList only to this isolated test tab.
  await desktop.addInitScript(() => {
    const match = window.matchMedia.bind(window);
    const mode = match("(display-mode: standalone)");
    window.matchMedia = (q) => (q === mode.media ? mode : match(q));
    window.testInstalled = () => {
      Object.defineProperty(mode, "matches", { value: true });
      mode.dispatchEvent(new Event("change"));
    };
  });
  await desktop.goto(base + "/?safe=1");
  await desktop.waitForSelector(".start:enabled");
  const desktopSession = await ctx.newCDPSession(desktop);
  assert.deepEqual(
    (await desktopSession.send("Page.getInstallabilityErrors"))
      .installabilityErrors,
    [],
  );
  await desktop.evaluate(() =>
    window.dispatchEvent(
      new Event("beforeinstallprompt", { cancelable: true }),
    ),
  );
  await desktop.locator(".install").waitFor();
  await desktop.screenshot({ path: "playtest-pwa-desktop.png" });
  await desktop.evaluate(() => window.testInstalled());
  await desktop.locator(".install").waitFor({ state: "hidden", timeout: 3000 });
  await desktop.close();
  console.log("Desktop layout and standalone button suppression passed");
  const ios = await ctx.newPage();
  await ios.addInitScript(
    (ua) => Object.defineProperty(navigator, "userAgent", { value: ua }),
    devices["iPhone 13"].userAgent,
  );
  await ios.goto(base + "/?safe=1");
  await ios.waitForSelector(".start:enabled");
  await ios.locator(".install").tap();
  await ios.getByRole("tooltip").waitFor();
  await ios.screenshot({ path: "playtest-pwa-ios.png" });
  await ios.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await ios.locator(".install").waitFor({ state: "hidden" });
  await ios.close();
  assert.deepEqual(errors, []);
  console.log("iOS tooltip and installed state passed");
} finally {
  await ctx.close();
}
