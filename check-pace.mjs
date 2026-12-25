import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({
    hasTouch: true,
    viewport: { width: 680, height: 400 },
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e);
    console.error(e);
  });
  await p.goto(process.env.URL || "http://localhost:3000");
  await p.locator(".start").click();
  await p.waitForSelector("main[data-phase=running]");
  const shots = await p.evaluate(
    () =>
      new Promise((resolve) => {
        const out = {};
        const step = () => {
          const d = Number(document.querySelector("#distance").innerText);
          const press = (code) =>
            window.dispatchEvent(new KeyboardEvent("keydown", { code }));
          if (d >= 17 && !out.j) {
            press("ArrowUp");
            out.j = true;
          }
          if (d >= 20 && !out.jump)
            out.jump = document.querySelector("canvas").toDataURL();
          if (d >= 34 && !out.s) {
            press("ArrowDown");
            out.s = true;
          }
          if (d >= 37 && !out.slide)
            out.slide = document.querySelector("canvas").toDataURL();
          if (d >= 45 && !out.l) {
            press("ArrowLeft");
            out.l = true;
          }
          if (
            d >= 60 ||
            document.querySelector("main").dataset.phase !== "running"
          ) {
            out.distance = d;
            resolve(out);
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
  );
  console.log(shots.distance);
  assert.deepEqual(errors, []);
  assert.ok(shots.distance >= 60);
  assert.ok(shots.jump && shots.slide);
  for (const n of ["slide", "jump"])
    if (shots[n])
      (await import("node:fs")).writeFileSync(
        "playtest-" + n + "-actual.png",
        Buffer.from(shots[n].split(",")[1], "base64"),
      );
} finally {
  await b.close();
}
