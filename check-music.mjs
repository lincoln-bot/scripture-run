import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    ...devices["Pixel 5"],
    deviceScaleFactor: 1,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.channels = [];
    const source = AudioContext.prototype.createMediaElementSource;
    AudioContext.prototype.createMediaElementSource = function (audio) {
      const node = source.call(this, audio);
      channels.push(audio);
      const connect = node.connect;
      node.connect = function (gain) {
        audio.level = gain.gain;
        const link = gain.connect;
        gain.connect = function (bus) {
          window.volume = bus.gain;
          return link.call(this, bus);
        };
        return connect.call(this, gain);
      };
      return node;
    };
  });
  await p.goto(process.env.URL || "http://localhost:3554/?safe=1");
  await p.waitForSelector(".start:enabled");
  assert.equal(await p.evaluate(() => channels.length), 0);
  const tap = (name) => p.getByRole("button", { name, exact: true }).tap();
  await p.touchscreen.tap(150, 135);
  await p.waitForFunction(() => channels.some((a) => a.currentTime > 0.2));
  await p.waitForSelector("#song-toast:not([hidden])");
  const now = () => p.evaluate(() => channels.find((a) => !a.paused)?.src);
  const heard = [await now()];
  for (let i = 0; i < 4; i++) {
    await tap("Next Track");
    await p.waitForFunction(() =>
      channels.every(
        (a) => !a.paused && a.level.value > 0.08 && a.level.value < 0.92,
      ),
    );
    if (i === 0) {
      await tap("Mute");
      await p.waitForFunction(() => channels.every((a) => a.paused));
      await tap("Unmute");
    }
    await p.waitForFunction(
      () =>
        channels.filter((a) => !a.paused).length === 1 &&
        channels.some((a) => !a.paused && a.level.value > 0.99),
    );
    heard.push(await now());
  }
  console.log(heard);
  assert.equal(new Set(heard).size, 5);
  await p.locator(".start").tap();
  await tap("Pause");
  await p.waitForFunction(() => channels.every((a) => a.paused));
  await tap("Next Track");
  await p.getByText("Resume", { exact: true }).tap();
  await p.waitForSelector("main[data-phase=quiz]", { timeout: 60000 });
  await p.waitForFunction(() => Math.abs(volume.value - 0.068) < 0.003);
  assert.deepEqual(errors, []);
  console.log("Shuffle, fades, mute, pause, skip and quiz gain passed");
} finally {
  await browser.close();
}
