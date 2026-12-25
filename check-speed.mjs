import { chromium, devices } from "playwright-core";
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const page = await b.newPage({ ...devices["Pixel 5"] });
  if (process.env.THROTTLE) {
    const c = await page.context().newCDPSession(page);
    await c.send("Emulation.setCPUThrottlingRate", {
      rate: Number(process.env.THROTTLE),
    });
  }
  page.on("pageerror", (e) => console.log(e.message));
  await page.addInitScript(() => {
    localStorage.setItem("covenant.mute", "1");
    window.framesLog = [];
    window.calls = 0;
    window.vertices = 0;
    for (const k of [
      "drawElements",
      "drawArrays",
      "drawElementsInstanced",
      "drawArraysInstanced",
    ]) {
      const old = WebGL2RenderingContext.prototype[k];
      WebGL2RenderingContext.prototype[k] = function (...args) {
        calls++;
        vertices +=
          args[k.includes("Elements") ? 1 : 2] *
          (k.includes("Instanced") ? args.at(-1) : 1);
        return old.apply(this, args);
      };
    }
    let last = 0;
    function step(t) {
      if (last && document.querySelector("main")?.dataset.phase === "running")
        framesLog.push([t - last, calls, vertices]);
      calls = vertices = 0;
      last = t;
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
  await page.goto(process.env.URL || "http://localhost:3554/?safe=1");
  await page.locator(".start:enabled").tap({ timeout: 60000 });
  await page.waitForSelector("main[data-phase=quiz]", { timeout: 120000 });
  console.log(
    await page.evaluate(() => {
      const data = framesLog.slice(1).sort((a, b) => a[0] - b[0]);
      return {
        samples: data.length,
        median: data[Math.floor(data.length / 2)],
        p90: data[Math.floor(data.length * 0.9)],
        fps: (1000 * data.length) / data.reduce((s, x) => s + x[0], 0),
      };
    }),
  );
} finally {
  await b.close();
}
