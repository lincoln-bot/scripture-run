import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ viewport: { width: 760, height: 440 } });
p.on("pageerror", (e) => console.error(e));
try {
  await p.addInitScript(() => {
    window.logAudio = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      logAudio.push(["buffer", this.buffer.duration]);
      return start.apply(this, args);
    };
    const osc = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      logAudio.push(["osc", this.type]);
      return osc.apply(this, args);
    };
    if (window.speechSynthesis)
      window.speechSynthesis.speak = (u) => logAudio.push(["voice", u.text]);
  });
  await p.goto((process.env.URL || "http://localhost:3000") + "?perf=1");
  await p.getByLabel("Choose runner").click();
  await p.getByRole("heading", { name: "David" }).waitFor();
  await p.keyboard.press("ArrowLeft");

  await p.getByRole("heading", { name: "Gideon" }).waitFor();
  assert.ok(await p.locator(".selectRunner").isDisabled());
  await p.waitForTimeout(1500);
  await p.screenshot({ path: "playtest-wide.png" });
  await p.keyboard.press("Escape");
  await p.getByRole("heading", { name: "Scripture Run" }).waitFor();
  await p.keyboard.press("Space");
  await p.waitForSelector("main[data-phase=running]");
  await p.waitForFunction(
    () => Number(document.getElementById("distance").innerText) >= 1,
  );
  await p.keyboard.press("w");
  await p.waitForFunction(
    () => Number(document.getElementById("distance").innerText) >= 7,
  );
  await p.keyboard.press("s");
  await p.waitForFunction(() =>
    document.getElementById("performance")?.textContent.includes("×"),
  );
  await p.waitForSelector("main[data-phase=quiz]", { timeout: 90000 });
  const log = await p.evaluate(() => logAudio);
  console.log(log);
  assert.ok(log.some((e) => e[1] === "Lord, help me!"));
  assert.ok(log.some((e) => e[0] === "buffer" && Math.abs(e[1] - 0.34) < 0.01));
  assert.ok(log.filter((e) => e[1] === "triangle").length >= 3);
} finally {
  await b.close();
}
