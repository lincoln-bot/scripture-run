import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await b.newPage({
    ...devices["Pixel 5"],
    deviceScaleFactor: 1,
    serviceWorkers: "block",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const url = process.env.URL || "http://localhost:3554";
  await p.goto(url + "/?safe=1");
  await p.locator(".start:enabled").tap();
  const share = p.locator(".share-action:enabled");
  await share.waitFor({ timeout: 60000 });
  assert.equal(await share.getAttribute("data-record"), "true");
  await p.screenshot({ path: "/tmp/results.png" });
  await p.locator(".preview-card").tap();
  assert.deepEqual(
    await p
      .locator("dialog[open] img")
      .evaluate((img) => [img.naturalWidth, img.naturalHeight]),
    [1080, 1920],
  );
  assert.equal(
    await p.locator("dialog a").getAttribute("href"),
    new URL(url).origin,
  );
  await p.locator("dialog button").tap();
  await p.locator(".copy-link").tap();
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    new URL(url).origin,
  );
  await p.evaluate(() =>
    Object.defineProperty(navigator, "canShare", {
      value: () => false,
      configurable: true,
    }),
  );
  const download = p.waitForEvent("download");
  await share.tap();
  const file = await download;
  assert.equal(file.suggestedFilename(), "scripture-run-score.png");
  await file.saveAs("/tmp/score.png");
  await p.getByText("Score card saved & link copied! Ready to post.").waitFor();
  const text = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /in Scripture Run!/);
  assert.ok(text.endsWith(new URL(url).origin));
  await p.evaluate(() => {
    Object.defineProperty(navigator, "canShare", {
      value: ({ files }) => files.length === 1 && files[0].type === "image/png",
      configurable: true,
    });
    navigator.share = async ({ files, title, text, url }) => {
      window.sent = [files[0].name, title, text, url];
    };
  });
  await share.tap();
  assert.deepEqual(await p.evaluate(() => window.sent), [
    file.suggestedFilename(),
    "Scripture Run High Score",
    text.split("\n")[0],
    new URL(url).origin,
  ]);
  await p.evaluate(
    () =>
      (navigator.share = async () => {
        throw new DOMException("cancel", "AbortError");
      }),
  );
  let downloads = 0;
  p.on("download", () => downloads++);
  await share.tap();
  await p.setViewportSize({ width: 320, height: 568 });
  await p.screenshot({ path: "/tmp/small.png" });
  assert.equal(downloads, 0);
  await p.locator(".result-card .start").tap();
  await p.waitForSelector(".raceHud");
  assert.deepEqual(errors, []);
  console.log(
    "Preview, PNG, download, clipboard, share payload, cancellation and restart passed",
  );
} finally {
  await b.close();
}
