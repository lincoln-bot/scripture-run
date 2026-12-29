import { chromium, devices } from "playwright-core";
import { questions } from "./src/data/bibleQuestions.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  for (const [width, height] of [
    [390, 844],
    [320, 550],
    [360, 640],
    [412, 915],
  ]) {
    const p = await browser.newPage({
      ...devices["Pixel 5"],
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(process.env.URL ?? "http://localhost:3981/?safe=1");
    await p.waitForSelector(".start:enabled");
    const inset = width === 412 ? 30 : 0;
    if (inset)
      await p.addStyleTag({
        content: "main[data-phase]{--safe-top:30px;--safe-bottom:30px}",
      });
    async function check(name, selector) {
      await p.waitForTimeout(420);
      await p.screenshot({ path: "playtest-" + width + "-" + name + ".png" });
      const boxes = await p
        .locator(selector)
        .evaluateAll((nodes) =>
          nodes.map((n) => n.getBoundingClientRect().toJSON()),
        );
      assert.ok(boxes.length);
      for (const b of boxes)
        assert.ok(
          b.x >= 0 &&
            b.y >= inset &&
            b.right <= width + 1 &&
            b.bottom <= height - inset + 1 &&
            b.height >= 48 &&
            b.width >= 48,
          JSON.stringify({ width, name, b }),
        );
      console.log(width, name);
    }
    await check("menu", ".choose,.start");
    await p.getByLabel("Choose runner").tap();
    await check("gallery", ".runner-cards button[aria-pressed=true],.selectRunner");
    for (const name of ["Jonah", "Daniel", "Samson", "David"]) {
      await p.getByLabel("Preview " + name).tap();
      await p.getByRole("heading", { name, exact: true }).waitFor();
    }
    await p.getByLabel("Back to menu").tap();
    await p.locator(".start").tap();
    await p.waitForSelector(".raceHud");
    await check("run", ".raceHud button");
    await p.waitForSelector(".quiz-card");
    await check("quiz", ".option");
    const options = p.locator(".option");
    assert.equal(await options.count(), 4);
    assert.ok(
      await options.evaluateAll((nodes) =>
        nodes.every(
          (n, i) =>
            !i ||
            n.getBoundingClientRect().top >
              nodes[i - 1].getBoundingClientRect().bottom,
        ),
      ),
    );
    const title = await p.locator(".quiz-card h2").textContent();
    const question = questions.find((q) => q.question === title);
    const correct = (await options.allTextContents()).findIndex(
      (t) => t.slice(1) === question.options[question.correctIndex],
    );
    assert.ok(correct >= 0);
    await options.nth((correct + 1) % 4).tap();
    await p.waitForSelector(".wrong");
    assert.deepEqual(
      await p
        .locator(".wrong,.right")
        .evaluateAll((nodes) =>
          nodes.map((n) => getComputedStyle(n).animationName).sort(),
        ),
      ["correct-flash", "wrong-shake"],
    );
    await p.screenshot({ path: "playtest-" + width + "-feedback.png" });
    await p.waitForSelector(".result-card", { timeout: 60000 });
    await check("over", ".result-card button:not(dialog button), .rank-form input");
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
}
