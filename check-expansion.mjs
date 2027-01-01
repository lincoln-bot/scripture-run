import { chromium, devices } from "playwright-core";
import { runners } from "./src/roster.ts";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({
    ...devices["Pixel 5"],
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  await p.addInitScript(() => {
    if (!localStorage.getItem("covenant.totals"))
      localStorage.setItem(
        "covenant.totals",
        JSON.stringify({ coins: 142500 }),
      );
    localStorage.setItem(
      "scripture.quests",
      JSON.stringify({
        answers: 40,
        sea: 2500,
        torches: 10,
        missions: 25,
        bestStreak: 10,
        longest: 2000,
      }),
    );
    localStorage.setItem("covenant.mute", "1");
  });
  await p.goto(process.env.URL || "http://localhost:3554/?safe=1");
  const shot = (name) =>
    p.screenshot({ path: "playtest-expansion-" + name + ".png" });
  for (const r of runners.slice(1)) {
    await p.waitForSelector(".start:enabled");
    await p.getByLabel("Choose runner").tap();
    await p.getByLabel("Next runner").tap();
    await p.getByRole("heading", { name: r.name, exact: true }).waitFor();
    await p.waitForTimeout(750);
    await shot(r.name);
    await p.locator(".selectRunner").tap();
    await p.locator(".start").tap();
    await p.waitForSelector("main[data-phase=quiz]", { timeout: 60000 });
    await p.locator(".option").first().tap();
    await p.waitForTimeout(150);
    await shot(r.asset);
    console.log(r.name, r.asset);
    await p.reload();
  }
  const stats = await p.evaluate(() =>
    JSON.parse(localStorage.getItem("covenant.totals")),
  );
  assert.equal(stats.runner, "Nehemiah");
  assert.equal(stats.unlocked.length, runners.length);
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
