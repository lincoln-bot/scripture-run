import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import assert from "node:assert/strict";
const prefix = "/games/scripture/";
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (path === "/") {
    res.setHeader("Content-Type", "text/html");
    return res.end(
      '<link rel="icon" href="data:,"><style>*{border:0;margin:0}iframe{width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" src="' +
        prefix +
        "index.html" +
        (process.env.GL ? "" : "?safe=1") +
        '"></iframe>',
    );
  }
  try {
    if (!path.startsWith(prefix)) throw Error();
    const data = await readFile("dist/" + path.slice(prefix.length));
    res.setHeader(
      "Content-Type",
      {
        ".html": "text/html",
        ".js": "application/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".mp3": "audio/mpeg",
        ".webp": "image/webp",
        ".woff2": "font/woff2",
      }[extname(path)] ?? "application/octet-stream",
    );
    res.end(data);
  } catch {
    console.log("missing", path);
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const errors = [];
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 800, height: 450 },
  });
  page.setDefaultTimeout(process.env.GL ? 120000 : 30000);
  await page.addInitScript(() => {
    window.decks = [];
    window.Audio = new Proxy(Audio, {
      construct(target, args) {
        const el = Reflect.construct(target, args);
        window.decks.push(el);
        return el;
      },
    });
  });
  page.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 210));
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await page.goto(
    "http://127.0.0.1:" +
      server.address().port +
      (process.env.TOP ? prefix + "index.html?safe=1" : "/"),
  );
  const f = process.env.TOP ? page.mainFrame() : page.frames()[1];
  async function resize(width, height) {
    await page.setViewportSize({ width, height });
    // The renderer observes the iframe resize on the next paint.
    await f.waitForFunction(
      ([w, h]) => {
        const canvas = document.querySelector(".game-canvas canvas");
        return canvas?.clientWidth === w && canvas.clientHeight === h;
      },
      [width, height],
    );
  }
  const click = (sel) => f.locator(sel).first().click();
  const inspect = async (name) => {
    await page.waitForTimeout(350);
    const info = await f.evaluate(() => {
      const panel =
        document.querySelector(".card") || document.querySelector("main");
      const rect = panel.getBoundingClientRect();
      const issues = [];
      for (const e of panel.querySelectorAll("*")) {
        const r = e.getBoundingClientRect();
        if (
          !r.width ||
          !r.height ||
          e.closest(".runner-cards,.board-scroll,[hidden]")
        )
          continue;
        if (
          r.top < -1 ||
          r.bottom > innerHeight + 1 ||
          r.left < -1 ||
          r.right > innerWidth + 1
        )
          issues.push([
            e.className,
            e.textContent.slice(0, 14),
            r.x,
            r.y,
            r.height,
          ]);
        if (
          [...e.childNodes].some(
            (n) => n.nodeType === 3 && n.textContent.trim(),
          ) &&
          parseFloat(getComputedStyle(e).fontSize) < 12
        )
          issues.push(["small", e.textContent.slice(0, 12)]);
      }
      return [rect.y, rect.height, issues.slice(0, 8)];
    });
    console.log(name, info);
    if (info[2].length) errors.push(name);
    if (process.env.SHOTS)
      await page.screenshot({ path: "playtest-portal-" + name + ".png" });
  };
  await f.waitForSelector(".start:enabled");
  if (process.env.ROTATE) {
    for (const [w, h] of [
      [360, 640],
      [800, 450],
    ]) {
      await resize(w, h);
      await inspect("rotate" + w);
    }
    assert.deepEqual(errors, []);
  } else {
    await f.evaluate(() =>
      window.dispatchEvent(
        new Event("beforeinstallprompt", { cancelable: true }),
      ),
    );
    assert.equal(await f.locator("main a,.install,.challenge-link").count(), 0);
    for (const [width, height] of [
      [800, 450],
      [360, 640],
    ]) {
      await resize(width, height);
      await inspect("menu" + width);
      for (const [name, open, close] of [
        [
          "gallery",
          '[aria-label="Choose runner"]',
          '[aria-label="Back to menu"]',
        ],
        [
          "settings",
          '[aria-label="Settings"]',
          '[aria-label="Close settings"]',
        ],
        ["board", ".board-button", '[aria-label="Close leaderboard"]'],
      ]) {
        await click(open);
        await f.waitForSelector(close);
        await inspect(name + width);
        await click(close);
      }
    }
    await f.waitForFunction(() =>
      window.decks.some((d) => !d.paused && d.currentTime > 0),
    );
    await f.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.ok(await f.evaluate(() => window.decks.every((d) => d.paused)));
    await f.evaluate(() => window.dispatchEvent(new Event("focus")));
    await f.waitForFunction(() => window.decks.some((d) => !d.paused));
    await click(".start");
    await f.waitForSelector("main[data-phase=running]");
    assert.ok(
      await f.evaluate(() =>
        ["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown", "Space"].every(
          (code) =>
            !window.dispatchEvent(
              new KeyboardEvent("keydown", {
                code,
                cancelable: true,
                repeat: true,
              }),
            ),
        ),
      ),
    );
    await f.evaluate(() => window.dispatchEvent(new Event("blur")));
    await f.waitForSelector("main[data-paused=true]");
    assert.ok(await f.evaluate(() => window.decks.every((d) => d.paused)));
    await f.evaluate(() => window.dispatchEvent(new Event("focus")));
    await click(".start");
    await f.waitForSelector(".quiz-card");
    for (const [width, height] of [
      [360, 640],
      [800, 450],
    ]) {
      await resize(width, height);
      await inspect("quiz" + width);
    }
    await f.waitForSelector(".result-card", { timeout: 45000 });
    assert.equal(
      await f.locator("main a,.share-action,.challenge-link").count(),
      0,
    );
    for (const [width, height] of [
      [800, 450],
      [360, 640],
    ]) {
      await resize(width, height);
      await inspect("result" + width);
    }
    assert.deepEqual(errors, []);
  }
} finally {
  await browser.close();
  server.close();
}
