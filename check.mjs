import { chromium } from "playwright-core";
import { questions } from "./src/data/bibleQuestions.ts";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({
  hasTouch: true,
  viewport: { width: 390, height: 844 },
});
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e);
  console.error(e);
});
const phase = (name) =>
  p.waitForSelector('main[data-phase="' + name + '"]', { timeout: 60000 });
const shot = (name) => p.screenshot({ path: "playtest-" + name + ".png" });
async function answer(correct, keyboard) {
  await phase("quiz");
  const title = await p.locator("h2").innerText();
  const q = questions.find((q) => q.question === title);
  const index = (await p.locator(".option").allTextContents()).findIndex(
    (s) => s.slice(1) === q.options[q.correctIndex],
  );
  assert.ok(index >= 0);
  console.log(q.id, q.difficulty, title);
  const choice = correct ? index : (index + 1) % 4;
  if (keyboard) await p.keyboard.press(String(choice + 1));
  else await p.locator(".option").nth(choice).tap();
  await p.locator(".right").waitFor();
  await p.keyboard.press(String(((choice + 1) % 4) + 1));
  await phase(correct ? "countdown" : "caught");
}
try {
  await p.goto(process.env.URL ?? "http://localhost:3000");
  if (process.env.LOW) {
    await p.getByLabel("Settings", { exact: true }).click();
    await p.locator(".quality").click();
    await p.getByText("Done").click();
  }
  await p.locator(".start").tap();
  await phase("running");
  await p.waitForFunction(
    () => Number(document.querySelector("#distance").innerText) > 3,
  );
  await shot("run");
  await phase("quiz");
  await shot("quiz");
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  await p.getByText("Resume").waitFor();
  await p.waitForTimeout(1200);
  await p.getByText("Resume").click();
  await answer(true, false);
  await phase("running");
  await answer(true, true);
  await phase("running");
  await phase("gameOver");
  console.log(await p.locator("article").innerText());
  await shot("end");
  await p.getByText("Run Again").click();
  await phase("running");
  await p.setViewportSize({ width: 860, height: 500 });
  await answer(false, true);
  await phase("gameOver");
  await p.getByText("Menu", { exact: true }).click();
  await phase("menu");
  await p.keyboard.press("Space");
  await phase("quiz");
  await phase("caught");
  await phase("gameOver");
  console.log(await p.evaluate(() => JSON.stringify(localStorage)));
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
