// Instrument only isolated dev pages. No game state or debug API ships.
import { chromium, devices } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  for (const device of ["phone", "tablet", "desktop"]) {
    const pixel = devices["Pixel 5"];
    const p = await browser.newPage(
      device === "desktop"
        ? { viewport: { width: 800, height: 500 } }
        : {
            ...pixel,
            deviceScaleFactor: 3,
            userAgent:
              device === "tablet"
                ? pixel.userAgent.replace(/Mobile/g, "")
                : pixel.userAgent,
            viewport:
              device === "tablet"
                ? { width: 640, height: 530 }
                : { width: 360, height: 740 },
          },
    );
    p.setDefaultTimeout(60000);
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 180));
    });
    await p.addInitScript(() => {
      localStorage.setItem("covenant.mute", "1");
      localStorage.setItem("scripture.tutorial", "true");
    });
    await p.route(/src\/(main|art)\.tsx/, async (route) => {
      const response = await route.fetch();
      const body = (await response.text())
        .replace(
          "const game = new Session(",
          "const game = window.testGame = new Session(",
        )
        .replace(
          "game.advance(game.active ? motionBudget(elapsed) : elapsed);",
          "game.advance(window.step||0);window.step=0;",
        )
        .replace(
          "warm.current.hero = hero;",
          "window.probe={scene,gl,low};warm.current.hero = hero;",
        );
      await route.fulfill({ response, body });
    });
    await p.goto(process.env.URL || "http://localhost:3922");
    await p.waitForSelector(".start:enabled");
    const report = () =>
      p.evaluate(() => {
        const { scene, gl, low } = window.probe;
        const pbr = new Set(),
          pools = [];
        scene.traverse((o) => {
          if (o.material?.isMeshStandardMaterial) pbr.add(o.material.uuid);
          if (o.isPoints) pools.push(o.geometry.attributes.position.count);
          if (
            o.isInstancedMesh &&
            o.material.transparent &&
            o.material.opacity !== 0.35
          )
            pools.push(o.instanceMatrix.count);
        });
        return {
          low,
          dpr: gl.getPixelRatio(),
          shadows: gl.shadowMap.enabled,
          aa: gl.getContext().getContextAttributes().antialias,
          programs: gl.info.programs.length,
          pbr: pbr.size,
          pools,
        };
      });
    const start = await report();
    console.log(device, start);
    assert.equal(start.low, device === "phone");
    if (device === "phone") {
      assert.ok(start.dpr <= 0.82 && start.dpr >= 0.5);
      assert.equal(start.shadows, false);
      assert.equal(start.aa, false);
      assert.equal(start.pbr, 0);
      for (const n of [6, 11, 8]) assert.ok(start.pools.includes(n));
      await p.locator(".start:enabled").tap();
      await p.waitForSelector("#faith-power");
      for (const distance of [50, 810, 1001, 1540]) {
        await p.evaluate((d) => {
          const r = testGame.run;
          r.distance = d;
          r.shield = 100;
          r.rows.forEach((row, i) => {
            row.z = d + 9 + i * 17;
            row.relic = i === 0 ? "scroll" : i === 1 ? "torch" : null;
            row.warning = i === 0 ? 1 : -1;
          });
          if (d === 50) {
            r.events.charge = 25;
            r.events.activate();
          }
          window.step = 0.1;
        }, distance);
        await p.waitForFunction(() => window.step === 0);
        const now = await report();
        console.log(distance, now.programs);
        assert.equal(now.programs, start.programs);
      }
    } else {
      assert.ok(start.pbr > 0);
      assert.ok(start.pools.includes(220));
    }
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
}
