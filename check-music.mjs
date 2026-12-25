import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  await p.addInitScript(() => {
    localStorage.setItem("covenant.low", "1");
    window.events = [];
    const proto = AudioBufferSourceNode.prototype;
    const start = proto.start,
      stop = proto.stop,
      connect = proto.connect;
    proto.connect = function (...args) {
      if (this.loop) window.bus = args[0];
      return connect.apply(this, args);
    };
    proto.start = function (...args) {
      if (this.loop)
        events.push([
          "loop",
          this.buffer.duration,
          args[1],
          this.context.state,
        ]);
      return start.apply(this, args);
    };
    proto.stop = function (...args) {
      if (this.loop) events.push(["stop"]);
      return stop.apply(this, args);
    };
  });
  await p.goto(process.env.URL || "http://localhost:3000");
  const tap = (name) => p.getByRole("button", { name, exact: true }).tap();
  await p.locator(".start").waitFor();
  assert.equal(await p.evaluate(() => events.length), 0);
  await p.touchscreen.tap(150, 135);
  await p.waitForFunction(() => window.bus?.context.state === "running");
  await tap("Mute");
  await tap("Unmute");
  await p.locator(".start").click();
  await p.waitForSelector("main[data-phase=running]");
  await p.keyboard.press("p");
  await p.getByText("Resume", { exact: true }).tap();
  await p.waitForSelector("main[data-phase=quiz]", { timeout: 60000 });
  await p.waitForFunction(() => bus.gain.value < 0.09);
  const log = await p.evaluate(() => events);
  console.log(log);
  assert.deepEqual(
    log.map((e) => e[0]),
    ["loop", "stop", "loop", "stop", "loop"],
  );
  assert.ok(log[0][1] > 175 && log[0][1] < 176);
  assert.ok(log[2][2] > 0 && log[4][2] > log[2][2]);
} finally {
  await browser.close();
}
