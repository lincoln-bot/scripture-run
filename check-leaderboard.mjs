// Start the test dev server with VITE_SUPABASE_URL=https://board.test VITE_SUPABASE_ANON_KEY=test-public npm run dev -- --port 3812
import assert from "node:assert/strict";
import { chromium, devices } from "playwright-core";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    ...devices["Pixel 5"],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    permissions: ["clipboard-write", "clipboard-read"],
  });
  const url = "http://localhost:3812";
  const errors = [],
    writes = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  await page.route(/src\/main\.tsx/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace(
        "const game = new Session(",
        "const game = window.game = new Session(",
      )
      .replace(
        "game.advance(game.active ? motionBudget(elapsed) : elapsed);",
        "game.advance(window.step||0);window.step=0;",
      );
    await route.fulfill({ response, body });
  });
  await page.routeWebSocket("wss://board.test/**", () => {});
  await page.route("https://board.test/**", async (route) => {
    const req = route.request();
    if (req.url().endsWith("/submit_score")) {
      writes.push(req.postDataJSON());
      return route.fulfill({ status: 204 });
    }
    const rows = Array.from({ length: 25 }, (_, i) => ({
      nickname: "Runner " + (i + 1),
      hero: "Moses",
      score: 3000 - i * 100,
      distance: 600 - i,
      place: i + 1,
      mine: false,
    }));
    if (writes.length)
      rows.push({
        nickname: "Lin Run",
        hero: "David",
        score: 310,
        distance: 100,
        place: 48,
        mine: true,
      });
    await route.fulfill({ json: rows });
  });
  const shot = (name) =>
    page.screenshot({ path: "playtest-board-" + name + ".png" });
  const wait = () =>
    page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done(1))),
        ),
    );
  const tap = (selector) => page.locator(selector).tap();
  await page.goto(url + "/?safe=1&rival=Peter%20K&target=12");
  await page.waitForSelector(".start:enabled");
  await shot("menu");
  await tap(".start");
  await page.waitForSelector("#rival-label:visible");
  await wait();
  await shot("arch");
  await page.evaluate(() => (window.step = 1.12));
  await wait();
  assert.ok(
    await page
      .locator("#rival-win")
      .evaluate((e) => getComputedStyle(e).opacity > 0),
  );
  await page.context().setOffline(true);
  await page.evaluate(() => {
    game.run.distance = 100;
    game.run.coins = 21;
    game.run.bonus = 0;
    game.revives = 2;
    game.crash();
    window.step = 1.2;
  });
  await page.waitForSelector("#nickname");
  await page.fill("#nickname", "badshit");
  await tap(".rank-form button");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("player_nickname")),
    null,
  );
  await page.fill("#nickname", "Lin Run");
  await shot("form");
  await tap(".rank-form button");
  await page.waitForSelector(".rank-badge");
  assert.equal(writes.length, 0);
  assert.equal(
    await page.evaluate(
      () => JSON.parse(localStorage.pending_score_sync).score,
    ),
    310,
  );
  await tap(".challenge-link");
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    url + "/?rival=Lin%20Run&target=100",
  );
  await page.context().setOffline(false);
  await page.getByText(/Global Rank #48/).waitFor();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].p_nickname, "Lin Run");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("pending_score_sync")),
    null,
  );
  await shot("result");
  await tap(".result-card .menu");
  await tap(".board-button");
  await page.waitForSelector(".runner-row[data-mine=true]");
  assert.equal(await page.locator(".runner-row").count(), 26);
  await shot("ranks");
  await page.context().setOffline(true);
  await page.getByText(/Offline/).waitFor();
  await page.context().setOffline(false);
  await page.evaluate(() =>
    localStorage.setItem(
      "pending_score_sync",
      JSON.stringify({ score: 999, distance: 600, hero: "Paul" }),
    ),
  );
  await page.reload();
  await page.waitForFunction(() => !localStorage.getItem("pending_score_sync"));
  assert.equal(writes.at(-1).p_score, 999);
  assert.equal(writes.at(-1).p_player_id, writes[0].p_player_id);
  assert.deepEqual(errors, []);
  console.log(
    "Challenge, offline save, reconnect, link encoding, profanity and pinned rank passed",
  );
} finally {
  await browser.close();
}
