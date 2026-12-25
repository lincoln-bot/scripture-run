import { chromium } from "playwright-core";
import fs from "node:fs";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  for (const name of (process.env.RUNNERS || "David Samson Daniel Jonah").split(
    " ",
  )) {
    const p = await b.newPage({
      hasTouch: true,
      viewport: { width: 270, height: 460 },
    });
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
          "const dt = Math.min(.1, elapsed);",
          "const dt=window.step||0; window.step=0;",
        )
        .replace(
          "game.advance(game.active ? dt : elapsed);",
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
    if (process.env.SHARP) {
      await tick(0.1, "start");
      for (const speed of [11.5, 21])
        for (const [exit, side, tag] of [
          [-1, -1, "left"],
          [1, 1, "right"],
          [0, -1, "teeL"],
          [0, 1, "teeR"],
        ]) {
          const label = tag + Math.round(speed);
          await p.setViewportSize(
            speed === 21
              ? { width: 480, height: 270 }
              : { width: 270, height: 460 },
          );
          await p.evaluate(
            ([speed, exit]) => {
              const r = state.game.run;
              r.turns.exit = exit;
              for (
                let i = 0;
                i < 1400 && r.turns.at - r.distance > speed * 0.85;
                i++
              ) {
                r.rows.forEach((row) => row.blocks.fill(null));
                r.speed = speed;
                r.advance(0.025);
              }
              r.speed = speed;
            },
            [speed, exit],
          );
          await tick(0.01, "", label + "-warn");
          await tick(0.52);
          if (exit)
            await p.keyboard.press(side === 1 ? "ArrowRight" : "ArrowLeft");
          else {
            const c = await p.context().newCDPSession(p);
            for (const [type, x] of [
              ["touchStart", 130],
              ["touchMove", 130 + 80 * side],
              ["touchEnd", 0],
            ])
              await c.send("Input.dispatchTouchEvent", {
                type,
                touchPoints: x ? [{ x, y: 175 }] : [],
              });
            await c.detach();
          }
          await tick(0.05, "", label + "-plant");
          assert.equal(
            await p.evaluate(() => state.game.run.turns.choice),
            side,
          );
          assert.ok(
            await p.evaluate(
              () => Math.abs(state.game.run.turns.cameraYaw) > 0,
            ),
          );
          await tick(0.054, "", label + "-swing");
          await tick(0.08, "", label + "-exit");
          assert.ok(
            await p.evaluate(
              () => Math.abs(state.game.run.turns.cameraYaw) > 1.57,
            ),
          );
          await tick(1.66);
        }
      await p.close();
      continue;
    }
    if (process.env.TURNS) {
      await tick(0.1, "start");
      for (const [exit, key, tag] of [
        [-1, "ArrowLeft", "left"],
        [0, "ArrowRight", "tee"],
        [1, "", "miss"],
      ]) {
        if (tag === "tee") await p.setViewportSize({ width: 520, height: 300 });
        if (tag === "miss")
          await p.setViewportSize({ width: 270, height: 460 });
        await p.evaluate((exit) => {
          const r = state.game.run;
          r.turns.exit = exit;
          for (
            let i = 0;
            i < 500 && r.turns.at - r.distance > r.speed * 0.86;
            i++
          ) {
            r.rows.forEach((row) => row.blocks.fill(null));
            r.advance(0.05);
          }
        }, exit);
        await tick(0.02, "", tag + "-ahead");
        await p.screenshot({
          path: "playtest-" + name + "-" + tag + "-hud.png",
        });
        if (tag === "tee") {
          const touch = await p.context().newCDPSession(p);
          for (const [type, x] of [
            ["touchStart", 155],
            ["touchMove", 260],
            ["touchEnd", 0],
          ]) {
            await touch.send("Input.dispatchTouchEvent", {
              type,
              touchPoints: x ? [{ x, y: 210 }] : [],
            });
          }
        } else if (key) await p.keyboard.press(key);
        const until = await p.evaluate(() => {
          const r = state.game.run;
          return (r.turns.at - r.distance) / r.speed;
        });
        await tick(until - 0.09, "", tag + "-entry");
        if (key) {
          assert.equal((await tick(0.24, "", tag + "-bend"))[3], "running");
          assert.equal(
            await p.evaluate(() => state.game.run.turns.choice),
            exit || 1,
          );
          await tick(0.27, "", tag + "-exit");
          await tick(1.31);
        } else {
          assert.equal((await tick(0.16))[3], "stumbling");
          await tick(0.54, "", "miss-chase");
          assert.equal((await tick(0.32))[3], "quiz");
          await tick(1.51, "answer");
          await tick(0.07, "", "auto");
          assert.equal((await tick(0.21, "", "aligned"))[3], "countdown");
          assert.equal((await tick(1.51))[3], "running");
          await tick(0.24, "", "protected");
        }
      }
      await p.close();
      continue;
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
