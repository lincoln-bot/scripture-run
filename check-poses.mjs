import { chromium } from "playwright-core";
import fs from "node:fs";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  for (const name of (
    process.env.RUNNERS ||
    "David Samson Daniel Jonah Moses Elijah Esther Paul Joshua Deborah Peter Gideon"
  ).split(" ")) {
    const p = await b.newPage({ viewport: { width: 270, height: 460 } });
    p.on("pageerror", (e) => console.error(e.message));
    await p.addInitScript((name) => {
      localStorage.setItem("covenant.low", "1");
      localStorage.setItem("covenant.mute", "1");
      localStorage.setItem(
        "covenant.totals",
        JSON.stringify({ runner: name, unlocked: [name] }),
      );
    }, name);
    // Control simulation time in this test tab only. No debug hooks in the bundle.
    await p.route(/src\/(main|art)\.tsx/, async (route) => {
      const response = await route.fetch();
      const body = (await response.text())
        .replace(
          "const dt = Math.min(maxDelta, elapsed);",
          "const dt=window.step||0; window.step=0;",
        )
        .replace(
          "game.advance(game.active ? motionBudget(elapsed) : elapsed);",
          "game.advance(dt);",
        )
        .replace(
          'const bar = document.getElementById("bar");',
          'window.state={game,hero,giant,motion,approach}; const bar = document.getElementById("bar");',
        )
        .replace(
          "gl.render(scene, camera);",
          "gl.render(scene,camera);if(window.snap){window.png=gl.domElement.toDataURL();window.snap=false;}",
        );
      await route.fulfill({ response, body });
    });
    await p.goto(process.env.URL || "http://localhost:3553");
    await p.waitForFunction(() => window.state);
    async function tick(dt, action = "", shot = "") {
      const out = await p.evaluate(
        async ([dt, action, shot]) => {
          const { game } = window.state;
          if (action === "start") game.start();
          else if (action === "crash") game.crash();
          else if (action === "answer") game.answer(game.question.correctIndex);
          else if (action === "wrong") game.answer(-1);
          else if (action) game.input(action);
          window.snap = !!shot;
          window.step = dt;
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          );
          const { giant, motion, approach } = window.state;
          return [
            motion,
            giant.body.visible,
            approach,
            game.phase,
            shot ? window.png : null,
            game.runner.name,
          ];
        },
        [dt, action, shot],
      );
      assert.equal(out[5], name);
      if (shot) {
        fs.writeFileSync(
          "playtest-" + name + "-" + shot + ".png",
          Buffer.from(out[4].split(",")[1], "base64"),
        );
        console.log(name, shot, ...out.slice(0, 4));
      }
      return out;
    }
    if (process.env.CAPTURE) {
      await tick(0.15, "start");
      await tick(0.6, "crash");
      await tick(0.22);
      await tick(1.51, "wrong");
      for (const [dt, label] of [
        [0.49, "reach"],
        [0.34, "contact"],
      ]) {
        await p.setViewportSize({ width: 270, height: 460 });
        assert.equal((await tick(dt, "", "portrait-" + label))[1], true);
        await p.setViewportSize({ width: 480, height: 270 });
        await tick(0);
        assert.equal((await tick(0, "", "landscape-" + label))[1], true);
      }
      await p.close();
      continue;
    }
    await p.getByLabel("Choose runner").click();
    await p.waitForTimeout(300);
    await tick(0.15, "", "front");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    assert.equal((await tick(0.12, "", "idle"))[1], false);
    assert.equal((await tick(0.18, "start", "run"))[1], false);
    await tick(0.16, "", "stride");
    await tick(0.055, "left", "lean");
    await tick(0.21, "jump", "jump");
    await tick(0.19);
    await tick(0.04);
    await tick(0.045, "", "land");
    await tick(0.155, "slide", "slide");
    await tick(0.38);
    await tick(0.23, "crash", "trip");
    await tick(0.36, "", "rush");
    await tick(0.23);
    await tick(1.51, "answer");
    await tick(1.51);
    await tick(0.2, "", "revive");
    await tick(1.56, "", "retreat");
    assert.equal((await tick(0.26, "", "clear"))[1], false);
    await tick(0.81, "crash");
    await tick(1.51, "wrong");
    await tick(0.48, "", "catch");
    await tick(0.27, "", "caught");
    await p.close();
  }
} finally {
  await b.close();
}
