import { chromium } from "playwright-core";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ hasTouch: true });
p.on("pageerror", console.error);
p.on("console", (m) => console.log(m.text().slice(0, 180)));
await p.goto("http://localhost:4173");
for (const [width, height] of [
  [1100, 700],
  [390, 844],
]) {
  await p.setViewportSize({ width, height });
  await p.waitForTimeout(1100);
  await p.screenshot({ path: "playtest-" + width + ".png" });
}
const until = async (n) => {
  await p.waitForFunction(
    (n) =>
      Number(document.querySelector("#distance").innerText) >= n ||
      document.body.innerText.includes("COLLISION"),
    n,
    { timeout: 45000 },
  );
  console.log(await p.locator("body").innerText());
};
const cdp = await p.context().newCDPSession(p);
async function swipe(x, y) {
  for (const type of ["touchStart", "touchMove", "touchEnd"])
    await cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd"
          ? []
          : [
              {
                x: 180 + (type === "touchMove" ? x : 0),
                y: 390 + (type === "touchMove" ? y : 0),
              },
            ],
    });
}
await p.locator(".start").tap();
await swipe(-80, 0);
await until(24);
await p.keyboard.press("p");
await p.getByText("Resume").click();
await p.getByText("Retry").waitFor({ timeout: 45000 });
console.log(await p.locator("body").innerText());
await p.setViewportSize({ width: 840, height: 500 });
await p.keyboard.press("Space");
await until(18);
await p.keyboard.press("ArrowUp");
await until(36);
await p.keyboard.press("s");
await until(42);
await p.keyboard.press("a");
await until(59);
if ((await p.locator("#distance").innerText().then(Number)) < 59)
  throw Error("Stopped before 59 m");
await b.close();
